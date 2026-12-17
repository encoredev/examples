/*
|--------------------------------------------------------------------------
| Routes file
|--------------------------------------------------------------------------
|
| The routes file is used for defining the HTTP routes.
|
*/

import { middleware } from '#start/kernel'
import router from '@adonisjs/core/services/router'
import { controllers } from '#generated/controllers'
import { loginThrottle, signupThrottle } from '#start/limiter'

router
  .group(() => {
    router.get('/', () => {
      return { hello: 'world' }
    })

    router
      .group(() => {
        router.post('signup', [controllers.NewAccount, 'store']).use(signupThrottle)
        router.post('login', [controllers.AccessTokens, 'store']).use(loginThrottle)
      })
      .prefix('auth')
      .as('auth')

    router
      .group(() => {
        router.get('profile', [controllers.Profile, 'show'])
        router.post('logout', [controllers.AccessTokens, 'destroy'])
      })
      .prefix('account')
      .as('profile')
      .use(middleware.auth())
  })
  // The service is added next to others, so everything is mounted under its name.
  .prefix('/{{name}}')
