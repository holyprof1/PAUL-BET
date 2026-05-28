import NextAuth from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'
import { compare } from 'bcryptjs'
import prisma from '@/lib/db'

const handler = NextAuth({
  providers: [
    CredentialsProvider({
      name: 'credentials',
      credentials: {
        email:    { label: 'Email',    type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null

        // Vérifier d'abord si c'est un saas_admin
        const saasAdmin = await prisma.saasAdmin.findUnique({
          where: { email: credentials.email },
        })
        if (saasAdmin) {
          const ok = await compare(credentials.password, saasAdmin.password)
          if (!ok) return null
          return {
            id:          saasAdmin.id,
            email:       saasAdmin.email,
            name:        saasAdmin.full_name,
            isSaasAdmin: true,
            agencyId:    null,
            role:        'saas_admin',
          }
        }

        // Sinon chercher dans les users agence
        const user = await prisma.user.findUnique({
          where: { email: credentials.email },
        })
        if (!user || !user.is_active) return null

        const ok = await compare(credentials.password, user.password)
        if (!ok) return null

        return {
          id:          user.id,
          email:       user.email,
          name:        user.full_name,
          isSaasAdmin: false,
          agencyId:    user.agency_id ?? null,
          role:        user.role,
        }
      },
    }),
  ],

  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id          = user.id
        token.isSaasAdmin = (user as any).isSaasAdmin
        token.agencyId    = (user as any).agencyId
        token.role        = (user as any).role
      }
      return token
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as any).id          = token.id
        ;(session.user as any).isSaasAdmin = token.isSaasAdmin
        ;(session.user as any).agencyId    = token.agencyId
        ;(session.user as any).role        = token.role
      }
      return session
    },
  },

  pages: {
    signIn: '/auth/login',
    error:  '/auth/login',
  },

  session: {
    strategy: 'jwt',
    maxAge:   24 * 60 * 60, // 24h
  },

  secret: process.env.NEXTAUTH_SECRET,
})

export { handler as GET, handler as POST }
