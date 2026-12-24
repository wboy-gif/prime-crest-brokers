import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { supabase, isSupabaseConfigured } from './lib/supabase';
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

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({data}) => setSession(data.session));
    const {data:{subscription}} = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session || !supabase) { setProfile(null); return; }
    loadDashboard();
  }, [session]);

  async function loadDashboard() {
    const uid = session.user.id;
    const p = await supabase.from('profiles').select('*').eq('user_id', uid).maybeSingle();
    if (p.error) { setMessage(p.error.message); return; }
    setProfile(p.data);
    if (p.data?.role === 'admin' && p.data?.approval_status === 'approved') {
      const q = await supabase.from('profiles').select('user_id,full_name,email,phone,approval_status,created_at').eq('approval_status','pending').order('created_at');
      if (!q.error) setPending(q.data || []);
    } else {
      const a = await supabase.from('accounts').select('*').eq('user_id',uid).maybeSingle();
      if (!a.error) {
        setAccount(a.data);
        if (a.data) { const tx = await supabase.from('account_transactions').select('*').eq('account_id',a.data.id).order('created_at',{ascending:false}).limit(10); if (!tx.error) setTransactions(tx.data || []); }
      }
    }
  }

  async function submitAuth(e) {
    e.preventDefault(); setBusy(true); setMessage('');
    try {
      if (mode === 'register') {
        const {data,error} = await supabase.auth.signUp({email:form.email,password:form.password,options:{data:{full_name:form.name,phone:form.phone}}});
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
    setBusy(true); setMessage('');
    const {error} = await supabase.from('profiles').update({approval_status:status}).eq('user_id',userId);
    setBusy(false);
    if (error) setMessage(error.message); else { setMessage(`Application ${status}.`); await loadDashboard(); }
  }

  async function logout() { await supabase.auth.signOut(); setAccount(null); setTransactions([]); setProfile(null); setMode('home'); }

  if (!isSupabaseConfigured) return <main className="shell"><header className="top"><div className="brand">PRIME CREST <span>BROKERS</span></div></header><section className="hero"><p className="eyebrow">TRADE WITH CLARITY</p><h1>A clearer way to approach markets.</h1><p>Explore a modern customer experience for market information, account applications and support.</p><div className="notice"><b>Setup required</b><br/>The website files are ready, but Supabase connection details must be added in Vercel as environment variables before registration and login can work.</div><div className="actions"><button onClick={()=>setMode('register')}>Open an account</button><button className="secondary" onClick={()=>setMode('login')}>Customer login</button></div></section><section className="cards"><article><b>Market information</b><p>Explore foreign exchange, shares, indices and commodities.</p></article><article><b>Account applications</b><p>Submit an application for administrator review.</p></article><article><b>Customer support</b><p>Find account and platform information in one place.</p></article></section><footer>© Prime Crest Brokers · Website platform</footer></main>;

  return <main className="shell"><header className="top"><div className="brand">PRIME CREST <span>BROKERS</span></div>{session && <button className="small secondary" onClick={logout}>Sign out</button>}</header>
    {!session && mode === 'home' && <><section className="hero"><p className="eyebrow">MARKETS · OPPORTUNITY · CLARITY</p><h1>Trade with clarity. Move with confidence.</h1><p>A professional customer platform for account applications, account information and support.</p><div className="actions"><button onClick={()=>setMode('register')}>Open an account</button><button className="secondary" onClick={()=>setMode('login')}>Customer login</button></div></section><section className="cards"><article><b>Markets</b><p>Foreign exchange, shares, indices and commodities.</p></article><article><b>How it works</b><p>Apply, await review and access your account after approval.</p></article><article><b>Account support</b><p>Keep account information and assistance together.</p></article></section></>}
    {!session && mode !== 'home' && <section className="panel"><button className="back" onClick={()=>{setMode('home');setMessage('')}}>← Back</button><h2>{mode==='register'?'Create an account':'Welcome back'}</h2><form onSubmit={submitAuth}>{mode==='register' && <><label>Full name<input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label><label>Phone number<input required value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})}/></label></>}<label>Email address<input type="email" required value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></label><label>Password<input type="password" minLength="8" required value={form.password} onChange={e=>setForm({...form,password:e.target.value})}/></label><button disabled={busy}>{busy?'Please wait…':mode==='register'?'Submit application':'Log in'}</button></form><p className="switch" onClick={()=>setMode(mode==='register'?'login':'register')}>{mode==='register'?'Already registered? Log in':'New here? Open an account'}</p>{message && <p className="message">{message}</p>}</section>}
    {session && <section className="panel"><p className="eyebrow">CUSTOMER WORKSPACE</p><h2>Hello, {profile?.full_name || session.user.email}</h2><p>Application status: <b>{profile?.approval_status || 'Loading'}</b></p>{profile?.approval_status==='pending' && <div className="notice">Your application is awaiting administrator review. You will be able to access your account after approval.</div>}{profile?.approval_status==='rejected' && <div className="notice">Your application was not approved. Please contact the platform administrator.</div>}{profile?.approval_status==='approved' && profile?.role==='admin' && <><h3>Pending applications</h3>{pending.length===0?<p>No pending applications.</p>:pending.map(x=><div className="person" key={x.user_id}><div><b>{x.full_name}</b><small>{x.email} · {x.phone}</small></div><div className="actions"><button className="small" disabled={busy} onClick={()=>approve(x.user_id,'approved')}>Approve</button><button className="small danger" disabled={busy} onClick={()=>approve(x.user_id,'rejected')}>Reject</button></div></div>)}</>}{profile?.approval_status==='approved' && profile?.role!=='admin' && <><h3>Your account</h3>{account?<><div className="account"><small>ACCOUNT NUMBER</small><strong>{account.account_number}</strong><small>AVAILABLE BALANCE</small><strong>{Number(account.balance).toLocaleString(undefined,{style:'currency',currency:account.currency||'NGN'})}</strong></div><h3>Recent activity</h3>{transactions.length?transactions.map(t=><div className="person" key={t.id}><span>{t.description}</span><b>{t.amount} {account.currency}</b></div>):<p>No transactions yet.</p>}</>:<p>Your account will appear here after activation.</p>}</>}{message && <p className="message">{message}</p>}</section>}
    <footer>© Prime Crest Brokers · Information and account access platform. No deposits, custody or trading execution are enabled by this starter release.</footer></main>;
}

createRoot(document.getElementById('root')).render(<App/>);
