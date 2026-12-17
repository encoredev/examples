/*
|--------------------------------------------------------------------------
| HTTP limiters
|--------------------------------------------------------------------------
|
| Login attempts are limited per email address, which stops password
| guessing against an account whichever address the requests come from.
| Signups share one limit across the service, which caps how fast accounts
| can be created without depending on the caller's address.
|
*/

import limiter from '@adonisjs/limiter/services/main'

export const loginThrottle = limiter.define('login', (ctx) => {
  const email = String(ctx.request.input('email', '')).toLowerCase()
  return limiter.allowRequests(10).every('1 minute').usingKey(`login_${email}`)
})

export const signupThrottle = limiter.define('signup', () => {
  return limiter.allowRequests(30).every('1 minute').usingKey('signup')
})
