/*
|--------------------------------------------------------------------------
| HTTP limiters
|--------------------------------------------------------------------------
|
| Login attempts are limited per email address, which stops password
| guessing against an account whichever address the requests come from.
|
*/

import limiter from '@adonisjs/limiter/services/main'

export const loginThrottle = limiter.define('login', (ctx) => {
  const email = String(ctx.request.input('email', '')).toLowerCase()
  return limiter.allowRequests(10).every('1 minute').usingKey(`login_${email}`)
})
