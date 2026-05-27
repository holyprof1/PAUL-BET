'use client'
import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/daygrid'
import timeGridPlugin from '@fullcalendar/timegrid'
import interactionPlugin from '@fullcalendar/interaction'
import listPlugin from '@fullcalendar/list'
import frLocale from '@fullcalendar/core/locales/fr'

interface Props {
  events: any[]
  onDateClick?: (date: string) => void
  onEventClick?: (event: any) => void
  onViewChange?: (viewName: string, currentStart: string) => void
  height?: string | number
  initialView?: string
  initialDate?: string
}

export default function FullCalendarWrapper({
  events, onDateClick, onEventClick, onViewChange,
  height = 'auto', initialView = 'dayGridMonth', initialDate,
}: Props) {
  return (
    <div className="h-full">
      <FullCalendar
        plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin, listPlugin]}
        initialView={initialView}
        initialDate={initialDate || undefined}
        locale={frLocale}
        headerToolbar={{
          left:   'prev,next today',
          center: 'title',
          right:  'dayGridMonth,timeGridWeek,timeGridDay,listMonth',
        }}
        buttonText={{
          month: 'Mois',
          week:  'Semaine',
          day:   'Jour',
          list:  'Liste',
        }}
        events={events}
        height={height}
        dateClick={info => onDateClick?.(info.dateStr)}
        eventClick={info => onEventClick?.(info.event)}
        datesSet={info => onViewChange?.(info.view.type, info.view.currentStart.toISOString().slice(0, 10))}
        eventDisplay="block"
        dayMaxEvents={4}
        slotMinTime="06:00:00"
        slotMaxTime="23:00:00"
        slotDuration="00:30:00"
        slotLabelInterval="01:00:00"
        slotLabelFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
        eventTimeFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
        nowIndicator={true}
        scrollTime="08:00:00"
        allDayText="Jour entier"
        allDaySlot={true}
      />
    </div>
  )
}
