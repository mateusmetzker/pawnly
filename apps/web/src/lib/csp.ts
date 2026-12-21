import { z } from 'zod'

// A página roda com `Content-Security-Policy: script-src 'self'`, sem `unsafe-eval`. O zod, por
// padrão, tenta compilar os schemas com `new Function`, e a CSP registra a tentativa como
// violação. Sem o compilador ele valida do mesmo jeito. Este módulo é o primeiro import do boot.
z.config({ jitless: true })
