import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { supabase, isSupabaseConfigured } from './supabase.js';
import './style.css';

function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [mode, setMode] = useState('home');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [form, setForm] = useState({name:'', phone:'', email:'', password:''});
  const [account, setAccount] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [pending, setPending] = useState([]);
  const [customers, setCustomers] = useState([]);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({data}) => setSession(data.session));
    const {data:{subscription}} = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session || !supabase) {
      setProfile(null); setAccount(null); setTransactions([]); setPending([]); setCustomers([]);
      return;
    }
    loadDashboard();
  }, [session]);

  async function loadDashboard() {
    if (!session || !supabase) return;
    setBusy(true);
    const uid = session.user.id;
    const p = await supabase.from('profiles').select('*').eq('user_id', uid).maybeSingle();
    if (p.error) { setMessage(p.error.message); setBusy(false); return; }
    setProfile(p.data);
    if (p.data?.role === 'admin' && p.data?.approval_status === 'approved') {
      const [q, c] = await Promise.all([
        supabase.from('profiles').select('user_id,full_name,email,phone,approval_status,created_at').eq('approval_status','pending').order('created_at'),
        supabase.from('profiles').select('user_id,full_name,email,phone,role,approval_status,created_at').order('created_at',{ascending:false}).limit(100)
      ]);
      if (q.error) setMessage(q.error.message); else setPending(q.data || []);
      if (c.error) setMessage(c.error.message); else setCustomers(c.data || []);
    } else if (p.data?.approval_status === 'approved') {
      const a = await supabase.from('accounts').select('*').eq('user_id',uid).maybeSingle();
      if (!a.error) {
        setAccount(a.data);
        if (a.data) {
          const tx = await supabase.from('account_transactions').select('*').eq('account_id',a.data.id).order('created_at',{ascending:false}).limit(10);
          if (!tx.error) setTransactions(tx.data || []);
        }
      }
    }
    setBusy(false);
  }

  async function submitAuth(e) {
    e.preventDefault(); setBusy(true); setMessage('');
    try {
      if (!supabase) throw new Error('The Supabase connection is not configured.');
      if (mode === 'register') {
        const {data,error} = await supabase.auth.signUp({
          email:form.email, password:form.password,
          options:{data:{full_name:form.name, phone:form.phone}}
        });
        if (error) throw error;
        setMessage(data.session ? 'Registration successful. Your application is awaiting review.' : 'Registration received. Check your email to confirm your address, then sign in.');
        setMode('login');
      } else {
        const {error} = await supabase.auth.signInWithPassword({email:form.email,password:form.password});
        if (error) throw error;
      }
    } catch (err) { setMessage(err.message || 'Something went wrong.'); }
    finally { setBusy(false); }
  }

  async function approve(userId, status) {
    if (!supabase) return;
    setBusy(true); setMessage('');
    const {error} = await supabase.from('profiles').update({approval_status:status}).eq('user_id',userId);
    if (error) setMessage(error.message);
    else { setMessage(`Application ${status}.`); await loadDashboard(); }
    setBusy(false);
  }

  async function logout() {
    if (supabase) await supabase.auth.signOut();
    setAccount(null); setTransactions([]); setProfile(null); setMode('home');
  }

  const isAdmin = profile?.role === 'admin' && profile?.approval_status === 'approved';

  if (!isSupabaseConfigured) return <main className="shell">
    <header className="top"><div className="brand">PRIME CREST <span>BROKERS</span></div></header>
    <section className="hero"><p className="eyebrow">TRADE WITH CLARITY</p><h1>A clearer way to approach markets.</h1>
      <p>Explore a modern customer experience for market information, account applications and support.</p>
      <div className="notice"><b>Setup required</b><br/>Add the Supabase project URL and publishable key in Vercel environment variables before registration and login can work.</div>
    </section><footer>© Prime Crest Brokers · Website platform</footer></main>;

  return <main className="shell">
    <header className="top"><div className="brand">PRIME CREST <span>BROKERS</span></div>
      {session && <button className="small secondary" onClick={logout}>Sign out</button>}
    </header>

    {!session && mode === 'home' && <>
      <section className="hero"><p className="eyebrow">MARKETS · OPPORTUNITY · CLARITY</p>
        <h1>Trade with clarity.<br/>Move with confidence.</h1>
        <p>A professional customer platform for account applications, account information and support.</p>
        <div className="actions"><button onClick={()=>setMode('register')}>Open an account</button>
          <button className="secondary" onClick={()=>setMode('login')}>Customer login</button>
          <button className="outline-light" onClick={()=>{setMessage('');setMode('admin-login')}}>Administrator login</button></div>
      </section>
      <section className="cards"><article><b>Markets</b><p>Foreign exchange, shares, indices and commodities.</p></article>
        <article><b>How it works</b><p>Apply, await review and access your account after approval.</p></article>
        <article><b>Account support</b><p>Keep account information and assistance together.</p></article></section>
    </>}

    {!session && mode !== 'home' && <section className="panel">
      <button className="back" onClick={()=>{setMode('home');setMessage('');}}>← Back</button>
      <p className="eyebrow">{mode === 'admin-login' ? 'SECURE ADMINISTRATOR ACCESS' : 'CUSTOMER ACCESS'}</p>
      <h2>{mode==='register'?'Create an account':mode==='admin-login'?'Administrator login':'Welcome back'}</h2>
      <form onSubmit={submitAuth}>
        {mode==='register' && <><label>Full name<input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
          <label>Phone number<input required value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})}/></label></>}
        <label>Email address<input type="email" required autoComplete="username" value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></label>
        <label>Password<input type="password" minLength="8" required autoComplete={mode==='register'?'new-password':'current-password'} value={form.password} onChange={e=>setForm({...form,password:e.target.value})}/></label>
        <button disabled={busy}>{busy?'Please wait…':mode==='register'?'Submit application':mode==='admin-login'?'Sign in to admin dashboard':'Log in'}</button>
      </form>
      {mode==='login' && <p className="switch" onClick={()=>setMode('register')}>New here? Open an account</p>}
      {mode==='register' && <p className="switch" onClick={()=>setMode('login')}>Already registered? Log in</p>}
      {mode==='admin-login' && <p className="hint">Administrator access is restricted to an approved admin profile. Customer accounts cannot enter this dashboard.</p>}
      {message && <p className="message">{message}</p>}
    </section>}

    {session && busy && !profile && <section className="panel"><p>Loading your secure workspace…</p></section>}

    {session && profile && isAdmin && <section className="dashboard">
      <div className="dashboard-head"><div><p className="eyebrow">ADMINISTRATION</p><h1>Admin dashboard</h1><p>Signed in as {session.user.email}</p></div><button className="secondary" onClick={loadDashboard} disabled={busy}>Refresh</button></div>
      <div className="stats"><article><small>PENDING APPLICATIONS</small><strong>{pending.length}</strong></article><article><small>REGISTERED PROFILES LOADED</small><strong>{customers.length}</strong></article><article><small>ADMIN ACCESS</small><strong>Approved</strong></article></div>
      <section className="panel wide"><div className="section-heading"><h2>Pending applications</h2><span>{pending.length} awaiting review</span></div>
        {pending.length===0 ? <p>No pending applications.</p> : pending.map(x=><div className="person" key={x.user_id}>
          <div><b>{x.full_name || 'Name not provided'}</b><small>{x.email} · {x.phone || 'No phone provided'}</small><small>Applied: {x.created_at ? new Date(x.created_at).toLocaleDateString() : 'Date unavailable'}</small></div>
          <div className="actions"><button className="small" disabled={busy} onClick={()=>approve(x.user_id,'approved')}>Approve</button><button className="small danger" disabled={busy} onClick={()=>approve(x.user_id,'rejected')}>Reject</button></div>
        </div>)}
      </section>
      <section className="panel wide"><div className="section-heading"><h2>Customer profiles</h2><span>Latest 100 profiles</span></div>
        {customers.map(x=><div className="person" key={x.user_id}><div><b>{x.full_name || 'Name not provided'}</b><small>{x.email} · {x.phone || 'No phone provided'}</small></div><span className={`status ${x.approval_status}`}>{x.approval_status}</span></div>)}
      </section>
      <p className="hint">Customer approval and profile information are shown here. Deposit/payment controls are not enabled in this release.</p>
      {message && <p className="message">{message}</p>}
    </section>}

    {session && profile && !isAdmin && <section className="panel">
      <p className="eyebrow">CUSTOMER WORKSPACE</p><h2>Hello, {profile.full_name || session.user.email}</h2>
      <p>Application status: <b>{profile.approval_status || 'Loading'}</b></p>
      {mode==='admin-login' && <div className="notice">This account does not have approved administrator access. Please use an approved administrator account.</div>}
      {profile.approval_status==='pending' && <div className="notice">Your application is awaiting administrator review. You will be able to access your account after approval.</div>}
      {profile.approval_status==='rejected' && <div className="notice">Your application was not approved. Please contact the platform administrator.</div>}
      {profile.approval_status==='approved' && profile.role!=='admin' && <>
        <h3>Your account</h3>{account ? <><div className="account"><small>ACCOUNT NUMBER</small><strong>{account.account_number}</strong><small>AVAILABLE BALANCE</small><strong>{Number(account.balance).toLocaleString(undefined,{style:'currency',currency:account.currency||'NGN'})}</strong></div>
          <h3>Recent activity</h3>{transactions.length ? transactions.map(t=><div className="person" key={t.id}><span>{t.description}</span><b>{t.amount} {account.currency}</b></div>) : <p>No transactions yet.</p>}</> : <p>Your account will appear here after activation.</p>}
      </>}
      {message && <p className="message">{message}</p>}
    </section>}

    {session && !profile && !busy && <section className="panel"><p>We couldn't load your profile. {message}</p><button onClick={logout}>Sign out</button></section>}
    <footer>© Prime Crest Brokers · Information and account access platform. No deposits, custody or trading execution are enabled by this release.</footer>
  </main>;
}
createRoot(document.getElementById('root')).render(<App/>);
