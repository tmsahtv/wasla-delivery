/* Simple client-side auth (demo only – stores users in the browser).
   For real security, replace with a backend + server-side password checks. */
const Auth = (() => {
  const USERS = "fleet_users_v2", SESSION = "fleet_session_v2";

  // Admin account. Password is stored as a SHA-256 hash, not as plain text.
  const ADMIN = { name: "Mohamed", email: "mohamed", role: "مدير النظام",
    pass: "a20a2b7bb0842d5cf8a0c06c626421fd51ec103925c1819a51271f2779afa730" };

  const get = (store, k) => { try { return store.getItem(k); } catch (e) { return null; } };
  const set = (store, k, v) => { try { store.setItem(k, v); } catch (e) {} };
  const del = (store, k) => { try { store.removeItem(k); } catch (e) {} };

  async function hash(txt) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(txt));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
  }
  const users = () => JSON.parse(get(localStorage, USERS) || "[]");
  const save = (u) => set(localStorage, USERS, JSON.stringify(u));

  async function seed() {
    const list = users().filter(u => u.email !== ADMIN.email);
    list.unshift(ADMIN);               // always keep the admin account current
    save(list);
  }
  async function register(name, email, password) {
    email = email.trim().toLowerCase();
    const list = users();
    if (email === ADMIN.email || list.some(u => u.email === email)) throw new Error("الحساب ده مسجّل بالفعل");
    list.push({ name: name.trim(), email, role: "محلل بيانات", pass: await hash(password) });
    save(list);
  }
  async function login(user, password, remember) {
    user = user.trim().toLowerCase();
    const all = [ADMIN, ...users().filter(u => u.email !== ADMIN.email)];
    const u = all.find(x => x.email === user);
    if (!u || u.pass !== await hash(password)) throw new Error("اسم المستخدم أو كلمة المرور غير صحيحة");
    set(remember ? localStorage : sessionStorage, SESSION, JSON.stringify({ name: u.name, email: u.email, role: u.role, at: Date.now() }));
  }
  const current = () => JSON.parse(get(sessionStorage, SESSION) || get(localStorage, SESSION) || "null");
  function logout() { del(sessionStorage, SESSION); del(localStorage, SESSION); location.href = "login.html"; }
  function guard() { if (!current()) location.replace("login.html"); }

  return { seed, register, login, current, logout, guard };
})();
