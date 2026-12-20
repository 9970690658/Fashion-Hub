/* Employee login / register / forgot password (index.html) */
(async function () {
  if (await Store.auth.current("employee")) { location.replace("employee.html"); return; }
  const art = {
    heading: "Your daily work,<br>one clean place.",
    text: "Login to see the leads given to you today, call customers, track your sales and your commission.",
    points: ["Fresh leads from admin every day", "Follow-ups and interested customers in one list", "Your confirmed sales and 20% commission", "Login and logout time is recorded"]
  };
  const msgBox = (t, c = "err") => `<div class="notice ${c}" id="msg" ${t ? "" : 'style="display:none"'}>${esc(t || "")}</div>`;
  const setMsg = (t, c = "err") => { const m = $("#msg"); m.className = "notice " + c; m.textContent = t; m.style.display = "block"; };

  function loginView(note) {
    authLayout({ ...art, title: "Employee login", sub: "Sign in with the email you registered with.",
      form: `${note ? `<div class="notice ok">${esc(note)}</div>` : ""}${msgBox("")}<form id="f">
        <div class="field"><label>Email</label><input name="email" type="email" required autocomplete="username" placeholder="you@example.com"></div>
        <div class="field"><label>Password</label><input name="password" type="password" required autocomplete="current-password"></div>
        <button class="btn block">Login</button></form>`,
      foot: `<button class="linkbtn" id="toForgot">Forgot password?</button><span>·</span><span>New here? <button class="linkbtn" id="toReg">Register</button></span>` });
    $("#toReg").onclick = registerView; $("#toForgot").onclick = forgotView;
    $("#f").onsubmit = async e => {
      e.preventDefault(); const f = new FormData(e.target), b = $("button.btn", e.target); b.disabled = true;
      try { await Store.auth.login("employee", f.get("email"), f.get("password")); location.href = "employee.html"; }
      catch (err) { setMsg(err.message); b.disabled = false; }
    };
  }
  function registerView() {
    authLayout({ ...art, title: "Employee registration", sub: "Fill your details. The admin must approve you before you can login.",
      form: `${msgBox("")}<form id="f">
        <div class="field"><label>Full name</label><input name="name" required maxlength="60" autocomplete="name"></div>
        <div class="field"><label>Email</label><input name="email" type="email" required autocomplete="email"></div>
        <div class="field"><label>Mobile number</label><input name="phone" inputmode="numeric" required maxlength="14" placeholder="10 digit number" autocomplete="tel"></div>
        <div class="two"><div class="field"><label>Password</label><input name="password" type="password" minlength="8" required autocomplete="new-password"><span class="hint">At least 8 characters</span></div>
        <div class="field"><label>Confirm password</label><input name="confirm" type="password" minlength="8" required autocomplete="new-password"></div></div>
        <button class="btn block">Submit registration</button></form>`,
      foot: `<span>Already registered? <button class="linkbtn" id="toLogin">Login</button></span>` });
    $("#toLogin").onclick = () => loginView();
    $("#f").onsubmit = async e => {
      e.preventDefault(); const f = new FormData(e.target);
      if (f.get("password") !== f.get("confirm")) return setMsg("Passwords do not match.");
      try {
        await Store.auth.register({ name: f.get("name"), email: f.get("email"), phone: f.get("phone"), password: f.get("password") });
        authLayout({ ...art, title: "Registration received", sub: "Thank you! Your account is now waiting for admin approval.",
          form: `<div class="notice ok">You can login only after the admin approves your account. Please ask the admin to approve it.</div><button class="btn block" id="back">Go to login</button>`, foot: "" });
        $("#back").onclick = () => loginView();
      } catch (err) { setMsg(err.message); }
    };
  }
  function forgotView() {
    authLayout({ ...art, title: "Forgot password", sub: "Enter your registered email. The admin will give you a new temporary password.",
      form: `${msgBox("")}<form id="f"><div class="field"><label>Registered email</label><input name="email" type="email" required></div><button class="btn block">Send request to admin</button></form>`,
      foot: `<button class="linkbtn" id="toLogin">Back to login</button>` });
    $("#toLogin").onclick = () => loginView();
    $("#f").onsubmit = async e => {
      e.preventDefault(); await Store.auth.requestReset(new FormData(e.target).get("email"));
      loginView("Request sent. Contact the admin to get your new temporary password, then login and change it from your Profile.");
    };
  }
  loginView();
})();
