/* Admin-only login (demo – runs in the visitor's browser).
   Sign in at /admin/ → /admin/dashboard.html
   For real security, move this check to a backend. */
const Auth = (() => {
  const ADM = "wasla_admin_session";

  // Admin account. The password is kept only as a SHA-256 hash.
  const ADMIN = { user: "mohamed", name: "Mohamed", role: "مدير النظام",
    pass: "a20a2b7bb0842d5cf8a0c06c626421fd51ec103925c1819a51271f2779afa730" };

  const get = (k) => { try { return sessionStorage.getItem(k); } catch (e) { return null; } };
  const set = (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) {} };
  const del = (k) => { try { sessionStorage.removeItem(k); } catch (e) {} };

  async function hash(txt) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(txt));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
  }

  async function adminLogin(user, password) {
    if (user.trim().toLowerCase() !== ADMIN.user || await hash(password) !== ADMIN.pass)
      throw new Error("اسم المستخدم أو كلمة المرور غير صحيحة");
    set(ADM, JSON.stringify({ name: ADMIN.name, role: ADMIN.role, at: Date.now() }));
  }
  const currentAdmin = () => JSON.parse(get(ADM) || "null");
  function adminLogout() { del(ADM); location.href = "./"; }
  function guardAdmin() { if (!currentAdmin()) location.replace("./"); }

  return { adminLogin, currentAdmin, adminLogout, guardAdmin };
})();
