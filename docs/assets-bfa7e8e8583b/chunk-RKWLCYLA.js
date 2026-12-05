import{Aa as l,Ba as n}from"./chunk-BP2IWITM.js";function p(o,e){let t=(s,r,i,d="")=>`<label>${r}<input name="${s}" type="password" autocomplete="${i}" minlength="8" maxlength="128" ${d} required></label>`;return`<section class="card profile-security" aria-labelledby="profile-security-title">
    <span class="feature-icon">${l("lock")}</span>
    <div><h2 id="profile-security-title">\u041F\u0430\u0440\u043E\u043B\u044C</h2><p>\u0418\u0437\u043C\u0435\u043D\u0438\u0442\u0435 \u043F\u0430\u0440\u043E\u043B\u044C, \u043A\u043E\u0442\u043E\u0440\u044B\u043C \u0432\u0445\u043E\u0434\u0438\u0442\u0435 \u0432 \u0430\u043A\u043A\u0430\u0443\u043D\u0442.</p></div>
    <button type="button" class="button button-outline" data-password-open aria-haspopup="dialog" aria-controls="profile-password-dialog">\u0418\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u043F\u0430\u0440\u043E\u043B\u044C</button>
    ${e?`<p class="profile-saved" tabindex="-1" role="status" data-password-notice>${l("check")} ${n(e)}</p>`:""}
  </section>
  <dialog class="rental-dialog profile-password-dialog" id="profile-password-dialog" aria-labelledby="password-title">
    <header><span class="feature-icon">${l("lock")}</span><h2 id="password-title">\u0418\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0435 \u043F\u0430\u0440\u043E\u043B\u044F</h2></header>
    <form class="form-grid" data-action="changePassword">
      <input type="hidden" name="username" value="${n(o.email)}" autocomplete="username">
      ${t("currentPassword","\u0422\u0435\u043A\u0443\u0449\u0438\u0439 \u043F\u0430\u0440\u043E\u043B\u044C","current-password","autofocus")}
      ${t("newPassword","\u041D\u043E\u0432\u044B\u0439 \u043F\u0430\u0440\u043E\u043B\u044C","new-password",'aria-describedby="password-length"')}
      <p class="password-hint" id="password-length">\u041E\u0442 8 \u0434\u043E 128 \u0441\u0438\u043C\u0432\u043E\u043B\u043E\u0432.</p>
      ${t("confirmPassword","\u041F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u0435 \u043D\u043E\u0432\u044B\u0439 \u043F\u0430\u0440\u043E\u043B\u044C","new-password")}
      <label class="password-visibility"><input type="checkbox" data-password-visibility> \u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u043F\u0430\u0440\u043E\u043B\u0438</label>
      <p class="form-message" role="status" tabindex="-1"></p>
      <div class="password-actions">
        <button type="button" class="button button-outline" data-password-close>\u041E\u0442\u043C\u0435\u043D\u0430</button>
        <button type="submit" class="button button-dark">\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u043F\u0430\u0440\u043E\u043B\u044C</button>
      </div>
    </form>
  </dialog>`}function u(o){let e=o.querySelector(".profile-password-dialog");if(!e)return;let t=o.querySelector("[data-password-open]"),s=e.querySelector("form"),r=s.querySelectorAll('input[type="password"]'),i=s.querySelector("[data-password-visibility]"),d=s.querySelector(".form-message");t.addEventListener("click",()=>{o.querySelector("[data-password-notice]")?.remove(),t.focus({preventScroll:!0}),e.showModal()}),e.querySelector("[data-password-close]").addEventListener("click",()=>{s.dataset.busy||e.close()}),e.addEventListener("cancel",a=>{s.dataset.busy&&a.preventDefault()}),e.addEventListener("close",()=>{s.reset();for(let a of r)a.type="password";d.textContent=""}),i.addEventListener("change",()=>{for(let a of r)a.type=i.checked?"text":"password"})}export{p as a,u as b};
