import * as client from 'openid-client'
import type { GoogleConfig } from '../../config'

/**
 * O provedor OIDC do login com o Google (authorization code + PKCE, DA-08).
 * A api fala com ele por esta interface: os testes injetam um provedor falso
 * em `AppDeps.oidc`, e fora deles o provedor de verdade sai de
 * `config.google` pelo `openid-client`.
 */
export interface OidcClaims {
  /** O `sub` do ID token: o identificador da conta no provedor. */
  sub: string
  email?: string
  emailVerified: boolean
}

export interface OidcProvider {
  /** O endereço do provedor para onde o navegador vai. */
  authorizationUrl(input: { redirectUri: string; state: string; nonce: string; codeChallenge: string }): Promise<string>
  /**
   * Troca o código pelo ID token, valida (assinatura, issuer, audiência,
   * `state`, `nonce`, PKCE) e devolve as claims. Lança se algo não bater.
   */
  exchange(input: { callbackUrl: string; state: string; nonce: string; codeVerifier: string }): Promise<OidcClaims>
}

/** O que a rota de início precisa gerar para cada tentativa de login. */
export interface OidcAttempt {
  state: string
  nonce: string
  codeVerifier: string
  codeChallenge: string
}

export async function newOidcAttempt(): Promise<OidcAttempt> {
  const codeVerifier = client.randomPKCECodeVerifier()
  return {
    state: client.randomState(),
    nonce: client.randomNonce(),
    codeVerifier,
    codeChallenge: await client.calculatePKCECodeChallenge(codeVerifier),
  }
}

/**
 * O provedor de verdade. A descoberta (`/.well-known/openid-configuration`)
 * roda no primeiro uso e fica guardada; se falhar, a próxima tentativa refaz.
 * `allowInsecure` só é ligado no e2e, onde o provedor falso fala http.
 */
export function openidProvider(google: GoogleConfig, allowInsecure: boolean): OidcProvider {
  let discovered: Promise<client.Configuration> | undefined
  const configuration = (): Promise<client.Configuration> => {
    discovered ??= client
      .discovery(
        new URL(google.issuer),
        google.clientId,
        google.clientSecret,
        undefined,
        allowInsecure ? { execute: [client.allowInsecureRequests] } : undefined,
      )
      .catch((error: unknown) => {
        discovered = undefined
        throw error
      })
    return discovered
  }

  return {
    async authorizationUrl({ redirectUri, state, nonce, codeChallenge }) {
      const url = client.buildAuthorizationUrl(await configuration(), {
        redirect_uri: redirectUri,
        scope: 'openid email',
        state,
        nonce,
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
      })
      return url.href
    },
    async exchange({ callbackUrl, state, nonce, codeVerifier }) {
      const tokens = await client.authorizationCodeGrant(await configuration(), new URL(callbackUrl), {
        pkceCodeVerifier: codeVerifier,
        expectedState: state,
        expectedNonce: nonce,
        idTokenExpected: true,
      })
      const claims = tokens.claims()
      if (!claims) throw new Error('the provider did not return an ID token')
      const claimed: OidcClaims = { sub: claims.sub, emailVerified: claims.email_verified === true }
      if (typeof claims.email === 'string') claimed.email = claims.email
      return claimed
    },
  }
}
