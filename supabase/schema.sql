-- ============================================================
-- AgencyHub - Schéma complet de la base de données Supabase
-- ============================================================

-- Extension UUID
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- TABLE: users (profils, liés à auth.users)
-- ============================================================
CREATE TABLE public.users (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'employee' CHECK (role IN ('ceo', 'manager', 'employee')),
  avatar_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Trigger: auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.users (id, email, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.raw_user_meta_data->>'role', 'employee')
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================
-- TABLE: clients
-- ============================================================
CREATE TABLE public.clients (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  name TEXT NOT NULL,
  logo_url TEXT,
  contact_email TEXT,
  contact_name TEXT,
  color TEXT DEFAULT '#3b82f6',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID REFERENCES public.users(id)
);

-- ============================================================
-- TABLE: tasks
-- ============================================================
CREATE TABLE public.tasks (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'done', 'overdue')),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  assigned_to UUID REFERENCES public.users(id) ON DELETE SET NULL,
  due_date DATE,
  client_id UUID REFERENCES public.clients(id) ON DELETE SET NULL,
  created_by UUID NOT NULL REFERENCES public.users(id),
  tags TEXT[] DEFAULT '{}',
  alarm_sent BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Trigger: update updated_at
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER tasks_updated_at
  BEFORE UPDATE ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ============================================================
-- TABLE: calendar_events
-- ============================================================
CREATE TABLE public.calendar_events (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  title TEXT NOT NULL,
  start DATE NOT NULL,
  "end" DATE,
  all_day BOOLEAN DEFAULT true,
  color TEXT,
  type TEXT NOT NULL DEFAULT 'other' CHECK (type IN ('task', 'shoot', 'delivery', 'post', 'meeting', 'other')),
  client_id UUID REFERENCES public.clients(id) ON DELETE CASCADE,
  task_id UUID REFERENCES public.tasks(id) ON DELETE SET NULL,
  description TEXT,
  created_by UUID NOT NULL REFERENCES public.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- TABLE: note_sessions
-- ============================================================
CREATE TABLE public.note_sessions (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  title TEXT NOT NULL,
  date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID NOT NULL REFERENCES public.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- TABLE: notes
-- ============================================================
CREATE TABLE public.notes (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  session_id UUID NOT NULL REFERENCES public.note_sessions(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_by UUID NOT NULL REFERENCES public.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- TABLE: content_items (calendrier éditorial/production)
-- ============================================================
CREATE TABLE public.content_items (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  type TEXT NOT NULL DEFAULT 'image' CHECK (type IN ('image', 'video', 'carousel', 'story', 'reel', 'visuel', 'capture')),
  title TEXT NOT NULL,
  description TEXT,
  shoot_date DATE,
  delivery_date DATE NOT NULL,
  post_date DATE,
  status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'done', 'overdue')),
  assigned_to UUID REFERENCES public.users(id) ON DELETE SET NULL,
  platform TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- TABLE: notifications
-- ============================================================
CREATE TABLE public.notifications (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'info' CHECK (type IN ('alarm', 'reminder', 'info', 'warning')),
  read BOOLEAN NOT NULL DEFAULT false,
  task_id UUID REFERENCES public.tasks(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- FUNCTION: admin_create_user (CEO only)
-- ============================================================
CREATE OR REPLACE FUNCTION public.admin_create_user(
  p_email TEXT,
  p_full_name TEXT,
  p_role TEXT,
  p_password TEXT
)
RETURNS UUID AS $$
DECLARE
  v_user_id UUID;
BEGIN
  -- Create auth user
  v_user_id := (
    SELECT id FROM auth.users WHERE email = p_email LIMIT 1
  );

  IF v_user_id IS NULL THEN
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_user_meta_data, created_at, updated_at
    )
    VALUES (
      '00000000-0000-0000-0000-000000000000',
      uuid_generate_v4(),
      'authenticated',
      'authenticated',
      p_email,
      crypt(p_password, gen_salt('bf')),
      NOW(),
      jsonb_build_object('full_name', p_full_name, 'role', p_role),
      NOW(),
      NOW()
    )
    RETURNING id INTO v_user_id;
  END IF;

  -- Update profile role if exists
  UPDATE public.users SET role = p_role, full_name = p_full_name WHERE id = v_user_id;

  RETURN v_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================
-- FUNCTION: check_overdue_tasks (run via pg_cron or trigger)
-- Creates notifications for overdue tasks
-- ============================================================
CREATE OR REPLACE FUNCTION public.notify_overdue_tasks()
RETURNS void AS $$
DECLARE
  task_rec RECORD;
BEGIN
  FOR task_rec IN
    SELECT t.*, u.id as user_id
    FROM public.tasks t
    LEFT JOIN public.users u ON u.id = t.assigned_to
    WHERE t.due_date < CURRENT_DATE
      AND t.status NOT IN ('done', 'overdue')
      AND t.alarm_sent = false
  LOOP
    -- Mark task as overdue
    UPDATE public.tasks SET status = 'overdue', alarm_sent = true WHERE id = task_rec.id;

    -- Notify assigned user
    IF task_rec.assigned_to IS NOT NULL THEN
      INSERT INTO public.notifications (user_id, title, message, type, task_id)
      VALUES (
        task_rec.assigned_to,
        '⚠️ Tâche en retard',
        'La tâche "' || task_rec.title || '" est en retard. Deadline: ' || task_rec.due_date::TEXT,
        'alarm',
        task_rec.id
      );
    END IF;

    -- Notify creator
    IF task_rec.created_by IS NOT NULL AND task_rec.created_by != task_rec.assigned_to THEN
      INSERT INTO public.notifications (user_id, title, message, type, task_id)
      VALUES (
        task_rec.created_by,
        '⚠️ Tâche en retard',
        'La tâche "' || task_rec.title || '" assignée à ' || COALESCE((SELECT full_name FROM public.users WHERE id = task_rec.assigned_to), 'quelqu''un') || ' est en retard.',
        'alarm',
        task_rec.id
      );
    END IF;
  END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calendar_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.note_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Users: everyone can see active users, only own profile or CEO can modify
CREATE POLICY "users_select" ON public.users FOR SELECT TO authenticated USING (true);
CREATE POLICY "users_update_own" ON public.users FOR UPDATE TO authenticated USING (auth.uid() = id);
CREATE POLICY "users_update_ceo" ON public.users FOR UPDATE TO authenticated
  USING ((SELECT role FROM public.users WHERE id = auth.uid()) = 'ceo');

-- Clients: all authenticated can read/write
CREATE POLICY "clients_all" ON public.clients FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Tasks: all can read, create; only assignee/creator/manager/ceo can update
CREATE POLICY "tasks_select" ON public.tasks FOR SELECT TO authenticated USING (true);
CREATE POLICY "tasks_insert" ON public.tasks FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid());
CREATE POLICY "tasks_update" ON public.tasks FOR UPDATE TO authenticated
  USING (
    assigned_to = auth.uid() OR
    created_by = auth.uid() OR
    (SELECT role FROM public.users WHERE id = auth.uid()) IN ('ceo', 'manager')
  );

-- Calendar events: all can see, authenticated can create
CREATE POLICY "calendar_all" ON public.calendar_events FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Note sessions: all authenticated
CREATE POLICY "notes_sessions_all" ON public.note_sessions FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "notes_all" ON public.notes FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Content items: all authenticated
CREATE POLICY "content_all" ON public.content_items FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Notifications: only own
CREATE POLICY "notifications_own" ON public.notifications FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- ============================================================
-- REALTIME: enable for collaborative notepad
-- ============================================================
ALTER PUBLICATION supabase_realtime ADD TABLE public.notes;
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
