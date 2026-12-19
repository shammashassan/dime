import { createAuthClient } from "better-auth/react"
import { usernameClient, magicLinkClient, twoFactorClient, adminClient, organizationClient } from "better-auth/client/plugins"
import { passkeyClient } from "@better-auth/passkey/client"
import { ac, roles } from "@/lib/access"

export const authClient = createAuthClient({
  plugins: [
    usernameClient(),
    magicLinkClient(),
    twoFactorClient({
      onTwoFactorRedirect() {
        const search = typeof window !== "undefined" ? window.location.search : ""
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- intentional full reload to reset session/cache
        window.location.href = `/2fa${search}`
      }
    }),
    passkeyClient(),
    adminClient({ ac, roles }),
    organizationClient(),
  ],
})

export const { signIn, signUp, signOut, useSession, getSession } = authClient
