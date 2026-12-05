import{Aa as o,Ba as e}from"./chunk-BP2IWITM.js";function u({setting:a=!1,email:s,next:r,notice:n}){let l="/auth/login"+(r?"?"+new URLSearchParams({next:r}):""),c=a?"\u041D\u043E\u0432\u044B\u0439 \u043F\u0430\u0440\u043E\u043B\u044C":"\u0412\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u0442\u044C \u043F\u0430\u0440\u043E\u043B\u044C",i=a?s?"\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u043D\u043E\u0432\u044B\u0439 \u043F\u0430\u0440\u043E\u043B\u044C \u0434\u043B\u044F \u0430\u043A\u043A\u0430\u0443\u043D\u0442\u0430.":"\u0421\u0441\u044B\u043B\u043A\u0430 \u0434\u0435\u0439\u0441\u0442\u0432\u0443\u0435\u0442 \u0432 \u0431\u0440\u0430\u0443\u0437\u0435\u0440\u0435, \u0433\u0434\u0435 \u0432\u044B \u0435\u0451 \u0437\u0430\u043F\u0440\u043E\u0441\u0438\u043B\u0438. \u0415\u0441\u043B\u0438 \u043E\u043D\u0430 \u0443\u0441\u0442\u0430\u0440\u0435\u043B\u0430, \u0437\u0430\u043F\u0440\u043E\u0441\u0438\u0442\u0435 \u043D\u043E\u0432\u0443\u044E.":"\u0423\u043A\u0430\u0436\u0438\u0442\u0435 email \u0432\u0430\u0448\u0435\u0433\u043E \u0430\u043A\u043A\u0430\u0443\u043D\u0442\u0430.",t;return a&&s?t=`<form data-action="saveRecoveredPassword" class="form-grid">
      <input name="username" type="text" autocomplete="username" value="${e(s)}" hidden>
      <label>\u041D\u043E\u0432\u044B\u0439 \u043F\u0430\u0440\u043E\u043B\u044C<input name="password" type="password" autocomplete="new-password" minlength="8" maxlength="128" required aria-describedby="recovery-password-tip"></label>
      <p id="recovery-password-tip" class="password-hint">\u041E\u0442 8 \u0434\u043E 128 \u0441\u0438\u043C\u0432\u043E\u043B\u043E\u0432.</p>
      <label>\u041F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u0435 \u043F\u0430\u0440\u043E\u043B\u044C<input name="repeat" type="password" autocomplete="new-password" minlength="8" maxlength="128" required></label>
      <button class="button button-primary" type="submit">\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u043F\u0430\u0440\u043E\u043B\u044C ${o("check")}</button>
      <p class="form-message" tabindex="-1" role="status"></p>
    </form><form data-action="cancelPasswordRecovery" class="recovery-cancel">
      <button class="button button-outline" type="submit">\u0412\u0435\u0440\u043D\u0443\u0442\u044C\u0441\u044F \u043A\u043E \u0432\u0445\u043E\u0434\u0443</button><p class="form-message" tabindex="-1" role="status"></p>
    </form>`:a?t=`<div class="recovery-actions"><a class="button button-primary" href="/auth/recover">\u0417\u0430\u043F\u0440\u043E\u0441\u0438\u0442\u044C \u0441\u0441\u044B\u043B\u043A\u0443</a>
      <a class="button button-outline" href="${e(l)}">\u041A\u043E \u0432\u0445\u043E\u0434\u0443</a></div>`:t=`<form data-action="requestPasswordRecovery" class="form-grid">
      <label>Email<input name="email" type="email" autocomplete="email" maxlength="254" required></label>
      <p class="password-hint">\u041E\u0442\u043A\u0440\u043E\u0439\u0442\u0435 \u0441\u0441\u044B\u043B\u043A\u0443 \u0438\u0437 \u043F\u0438\u0441\u044C\u043C\u0430 \u0432 \u044D\u0442\u043E\u043C \u0436\u0435 \u0431\u0440\u0430\u0443\u0437\u0435\u0440\u0435.</p>
      <button class="button button-primary" type="submit">\u041E\u0442\u043F\u0440\u0430\u0432\u0438\u0442\u044C \u0441\u0441\u044B\u043B\u043A\u0443 ${o("arrow")}</button>
      <p class="form-message" tabindex="-1" role="status"></p>
    </form><p class="auth-alternate"><a href="${e(l)}">\u041A\u043E \u0432\u0445\u043E\u0434\u0443</a></p>`,`<section class="container page auth-page">
    <header class="auth-heading"><h1>${c}</h1><p>${i}</p></header>
    <div class="auth-layout"><div class="card form-card auth-form">
      ${n?`<p class="auth-notice" role="status" tabindex="-1" data-recovery-notice>${e(n)}</p>`:""}${t}
    </div></div></section>`}export{u as passwordRecoveryView};
