# Login com o Google

O login com o Google é opcional. Sem `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`, a api responde `{ "google": false }` em `/v1/auth/providers` e o botão não aparece. O e-mail e a senha funcionam do mesmo jeito.

## Criar a credencial

1. No [Google Cloud Console](https://console.cloud.google.com/), crie ou escolha um projeto.
2. Em **APIs e serviços**, **Tela de consentimento OAuth**, escolha o público externo e preencha o nome do app e o e-mail de contato. Os escopos usados são só `openid` e `email`.
3. Em **Credenciais**, **Criar credenciais**, **ID do cliente OAuth**, escolha **Aplicativo da Web**.
4. Em **URIs de redirecionamento autorizados**, cadastre `<PUBLIC_ORIGIN>/v1/auth/google/callback`. Para a stack no ar desta máquina: `http://localhost:8480/v1/auth/google/callback`.
5. Guarde o ID e o segredo do cliente.

O Google só aceita `http` em `localhost`. Em qualquer outro endereço (um IP, inclusive o do Tailscale) é preciso HTTPS.

## Ligar na stack

Crie um arquivo `.env` na raiz do repositório (ele fica fora do git):

```bash
PUBLIC_ORIGIN=http://localhost:8480
GOOGLE_CLIENT_ID=<SEU_CLIENT_ID>
GOOGLE_CLIENT_SECRET=<SEU_CLIENT_SECRET>
```

E suba de novo com `docker compose -f compose.yaml -f compose.live.yaml up -d`. Na VPS do autor, que publica no Easypanel por `scripts/live-up.sh`, as variáveis vão no ambiente do serviço `pawnly-api`.

| Variável | Para que serve |
| --- | --- |
| `PUBLIC_ORIGIN` | O endereço pelo qual as pessoas abrem o app. O redirecionamento do Google sai dele. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | A credencial. Sem as duas, o Google fica desligado. |
| `GOOGLE_ISSUER` | Opcional. O padrão é `https://accounts.google.com`. |
| `OIDC_ALLOW_INSECURE` | Só para o e2e, que usa um provedor falso em `http`. Nunca ligue em produção. |

Abra o app exatamente pelo endereço de `PUBLIC_ORIGIN`: o cookie que protege a volta do Google vale para um endereço só.

## O que acontece no login

- A api usa authorization code com PKCE. O token de sessão nunca passa pela URL: a volta traz um código de uso único, válido por 60 segundos.
- Só entra e-mail que o Google confirmou como verificado.
- Se já existe conta com senha para o mesmo e-mail, o Google assume a conta: a senha é apagada e as outras sessões caem. O progresso fica. A pessoa pode definir outra senha na tela da conta.
- Conta nova pelo Google exige marcar "Tenho 13 anos ou mais" na tela de criar conta.

## Testar sem o Google

`scripts/e2e-docker.sh 'e2e/specs/s06-*.spec.ts'` sobe um provedor OIDC falso e percorre o fluxo inteiro.
