// Deployment refresh: latest withdrawal request updates
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { supabase, isSupabaseConfigured } from './supabase.js';
import './style.css';

const DEFAULT_INTERNATIONAL_WITHDRAWAL_STEPS = [{"id":1,"title":"International transfer compliance review","description":"Review applicable international transfer requirements. No IMF-issued customer code is implied.","enabled":true},{"id":2,"title":"VAT assessment","description":"Determine whether VAT applies and show the actual tax calculation, if applicable.","enabled":true},{"id":3,"title":"Customer identity verification","description":"Confirm the customer's identity using approved verification records.","enabled":true},{"id":4,"title":"Beneficiary verification","description":"Confirm the recipient's name and account ownership.","enabled":true},{"id":5,"title":"International bank details verification","description":"Validate the destination bank and account details.","enabled":true},{"id":6,"title":"SWIFT/BIC verification","description":"Check the receiving bank's SWIFT/BIC identifier where required.","enabled":true},{"id":7,"title":"IBAN verification","description":"Validate the IBAN where the destination country and bank use one.","enabled":true},{"id":8,"title":"Anti-fraud screening","description":"Review the transaction for suspicious activity and unusual patterns.","enabled":true},{"id":9,"title":"Regulatory compliance screening","description":"Complete applicable sanctions and regulatory checks.","enabled":true},{"id":10,"title":"Currency conversion assessment","description":"Show the exchange rate, converted amount and actual conversion costs.","enabled":true},{"id":11,"title":"Withdrawal authorization","description":"Verify the unique, single-use code issued for this withdrawal.","enabled":true},{"id":12,"title":"Final withdrawal approval","description":"Complete authorized review before any payout is marked as completed.","enabled":true}];

function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [mode, setMode] = useState('home');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [form, setForm] = useState({name:'', phone:'', country_code:'NG', email:'', password:''});
  const [countries, setCountries] = useState([]);
  const [selectedCurrency, setSelectedCurrency] = useState(null);
  const [account, setAccount] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [allTransactions, setAllTransactions] = useState([]);
  const [statementFrom, setStatementFrom] = useState('');
  const [statementTo, setStatementTo] = useState('');
  const [savingsGoals, setSavingsGoals] = useState([]);
  const [goalForm, setGoalForm] = useState({title:'',target_amount:'',target_date:''});
  const [goalProgressDraft, setGoalProgressDraft] = useState({});
  const [financialRequests, setFinancialRequests] = useState([]);
  const [financialRequestForm, setFinancialRequestForm] = useState({type:'investment',amount:'',purpose:''});
  const [activeFeature, setActiveFeature] = useState('');
  const [pending, setPending] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [countryEdits, setCountryEdits] = useState({});
  const [accountRequests, setAccountRequests] = useState([]);
  const [adminRequests, setAdminRequests] = useState([]);
  const [adminNotifications, setAdminNotifications] = useState([]);
  const [customerNotifications, setCustomerNotifications] = useState([]);
  const [supportMessages, setSupportMessages] = useState([]);
  const [chatOpen, setChatOpen] = useState(false);
  const [supportLastReadAt, setSupportLastReadAt] = useState(0);
  const [selectedChatUser, setSelectedChatUser] = useState('');
  const [chatDraft, setChatDraft] = useState('');
  const [adminRequestFilter, setAdminRequestFilter] = useState('all');
  const [requestForm, setRequestForm] = useState({type:'deposit',amount:'',note:'',beneficiary_name:'',beneficiary_bank:'',beneficiary_account_number:'',beneficiary_country:'',withdrawal_method:'International bank transfer',bank_swift_bic:'',beneficiary_iban:''});
  const [customerWithdrawalStages,setCustomerWithdrawalStages]=useState([]);
  const [adminWithdrawalStages,setAdminWithdrawalStages]=useState([]);
  const [stageCodeDrafts,setStageCodeDrafts]=useState({});
  const [stageNotes,setStageNotes]=useState({});
  const [authorizationRequestId, setAuthorizationRequestId] = useState('');
  const [withdrawalCodeInput, setWithdrawalCodeInput] = useState('');
  const [withdrawalCodeDrafts, setWithdrawalCodeDrafts] = useState({});
  const [issuedWithdrawalCodes, setIssuedWithdrawalCodes] = useState({});
  const [activeMoneyAction, setActiveMoneyAction] = useState(null);
  const [showBalance, setShowBalance] = useState(true);
  const [directFunding, setDirectFunding] = useState({accountNumber:'',amount:''});
  const [menuOpen, setMenuOpen] = useState(false);
  const [recentTransactionsOpen, setRecentTransactionsOpen] = useState(false);
  const [theme, setTheme] = useState(() => { try { return localStorage.getItem('prime-crest-theme') || 'light'; } catch { return 'light'; } });
  const [siteSettings, setSiteSettings] = useState({site_name:'Prime Crest Banking',tagline:'Secure digital banking',welcome_message:'Welcome to Prime Crest Banking',support_email:'',support_phone:'',logo_url:'',brand_primary:'#071d55',brand_accent:'#087fe8',email_sender_name:'Prime Crest Banking',email_reply_to:''});
  const [settingsDraft, setSettingsDraft] = useState(null);
  const [withdrawalSteps, setWithdrawalSteps] = useState(DEFAULT_INTERNATIONAL_WITHDRAWAL_STEPS);
  const [withdrawalStepsDraft, setWithdrawalStepsDraft] = useState(DEFAULT_INTERNATIONAL_WITHDRAWAL_STEPS);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('prime-crest-theme', theme); } catch {}
  }, [theme]);

  useEffect(() => {
    if (window.location.pathname.replace(/\/+$/, '') === '/admin') setMode('admin-login');
  }, []);

  useEffect(() => {
    if (!supabase) return;
    supabase.from('site_settings').select('setting_key,setting_value').then(({data,error}) => {
      if (error) return;
      const values = Object.fromEntries((data || []).map(row => [row.setting_key, row.setting_value]));
      setSiteSettings(current => ({...current,...Object.fromEntries(Object.entries(values).filter(([key])=>key!=='international_withdrawal_steps').map(([key,value]) => [key, typeof value === 'string' ? value : String(value ?? '')])),brand_primary:'#071d55',brand_accent:'#087fe8'}));
      try { const parsed = JSON.parse(values.international_withdrawal_steps || 'null'); if (Array.isArray(parsed) && parsed.length === 12) { setWithdrawalSteps(parsed); setWithdrawalStepsDraft(parsed); } } catch {}
    });
  }, []);

  useEffect(() => {
    document.title = siteSettings.site_name || 'Prime Crest Banking';
    document.documentElement.style.setProperty('--brand-primary', siteSettings.brand_primary || '#17283e');
    document.documentElement.style.setProperty('--brand-accent', siteSettings.brand_accent || '#c5a65d');
  }, [siteSettings]);

  async function saveInternationalWithdrawalSteps(event) {
    event.preventDefault();
    if (!isAdmin || !supabase) return;
    if (!Array.isArray(withdrawalStepsDraft) || withdrawalStepsDraft.length !== 12 || withdrawalStepsDraft.some(step=>!String(step.title||'').trim() || !String(step.description||'').trim())) { setMessage('All 12 stages need a title and description.'); return; }
    setBusy(true); setMessage('');
    try {
      const {error} = await supabase.from('site_settings').upsert({setting_key:'international_withdrawal_steps',setting_value:JSON.stringify(withdrawalStepsDraft)},{onConflict:'setting_key'});
      if (error) throw error;
      setWithdrawalSteps(withdrawalStepsDraft);
      setMessage('International withdrawal stages saved and published for customers.');
    } catch (error) { setMessage('Could not save withdrawal stages: '+error.message+'. Confirm the website-settings migration has been run.'); }
    finally { setBusy(false); }
  }

  async function saveSiteSettings(event) {
    event.preventDefault();
    if (!isAdmin || !settingsDraft || !supabase) return;
    setBusy(true); setMessage('');
    try {
      const rows = Object.entries(settingsDraft).map(([setting_key,setting_value]) => ({setting_key,setting_value}));
      const {error} = await supabase.from('site_settings').upsert(rows,{onConflict:'setting_key'});
      if (error) throw error;
      setSiteSettings(current => ({...current,...settingsDraft}));
      setSettingsDraft(null);
      setMessage('Website settings saved and published for all visitors.');
    } catch (error) {
      setMessage('Could not save website settings: ' + error.message + '. Confirm that website-settings-migration.sql has been run in Supabase.');
    } finally { setBusy(false); }
  }

  useEffect(() => {
    if (!supabase) return;
    supabase.from('countries').select('country_code,country_name').eq('is_active', true).order('country_name')
      .then(({data,error}) => { if (error) setMessage('Could not load country list: ' + error.message); else setCountries(data || []); });
    supabase.auth.getSession().then(({data}) => setSession(data.session));
    const {data:{subscription}} = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'PASSWORD_RECOVERY') { setMessage('Choose a new password for your account.'); setMode('reset-password'); }
      setSession(next);
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!supabase || !form.country_code || mode !== 'register') { setSelectedCurrency(null); return; }
    let cancelled = false;
    async function loadCountryCurrency() {
      const mapping = await supabase.from('country_currencies').select('currency_code').eq('country_code', form.country_code).eq('is_default', true).maybeSingle();
      if (mapping.error || !mapping.data) { if (!cancelled) setSelectedCurrency(null); return; }
      const currency = await supabase.from('currencies').select('currency_code,currency_name,currency_symbol').eq('currency_code', mapping.data.currency_code).eq('is_active', true).maybeSingle();
      if (!cancelled) setSelectedCurrency(currency.data || null);
    }
    loadCountryCurrency();
    return () => { cancelled = true; };
  }, [form.country_code, mode]);

  useEffect(() => {
    if (!session || !supabase) {
      setProfile(null); setAccount(null); setTransactions([]); setPending([]); setCustomers([]); setAccountRequests([]); setAdminRequests([]);
      return;
    }
    loadDashboard();
  }, [session]);

  async function fetchFinancialRequests(userId = null, limit = 50) {
    let query = supabase.from('customer_financial_requests')
      .select('id,user_id,request_type,amount,currency,purpose,status,admin_note,created_at,disbursement_status,disbursed_at');
    if (userId) query = query.eq('user_id', userId);
    let result = await query.order('created_at', {ascending:false}).limit(limit);
    if (result.error && /disbursement_status|disbursed_at/i.test(result.error.message || '')) {
      let legacyQuery = supabase.from('customer_financial_requests')
        .select('id,user_id,request_type,amount,currency,purpose,status,admin_note,created_at');
      if (userId) legacyQuery = legacyQuery.eq('user_id', userId);
      result = await legacyQuery.order('created_at', {ascending:false}).limit(limit);
    }
    return result;
  }

  async function loadDashboard() {
    if (!session || !supabase) return;
    setBusy(true);
    try {
    const uid = session.user.id;
    const p = await supabase.from('profiles').select('*').eq('user_id', uid).maybeSingle();
    if (p.error) { setMessage('We could not load your profile: ' + p.error.message); return; }
    setProfile(p.data);
    if (p.data?.role === 'admin' && p.data?.approval_status === 'approved') {
      const [q, c, a] = await Promise.all([
        supabase.from('profiles').select('user_id,full_name,email,phone,country_code,approval_status,created_at').eq('approval_status','pending').order('created_at'),
        supabase.from('profiles').select('user_id,full_name,email,phone,country_code,role,approval_status,created_at').order('created_at',{ascending:false}).limit(100),
        supabase.from('accounts').select('id,user_id,account_number,currency,balance,status')
      ]);
      if (q.error) setMessage(q.error.message); else setPending(q.data || []);
      const requestsResult = await supabase.from('account_requests').select('id,user_id,account_id,request_type,amount,currency,status,customer_note,admin_note,created_at,authorization_status,authorization_issued_at,authorization_expires_at,authorization_verified_at,beneficiary_name,beneficiary_bank,beneficiary_account_number,beneficiary_country,withdrawal_method,bank_swift_bic,beneficiary_iban').order('created_at',{ascending:false}).limit(200);
      const productRequestsResult = await fetchFinancialRequests(null, 200);
      const notificationsResult = await supabase.from('app_notifications').select('id,event_type,title,body,related_id,created_at,read_at').order('created_at',{ascending:false}).limit(100);
      if (!notificationsResult.error) setAdminNotifications(notificationsResult.data || []);
      if (!productRequestsResult.error) setFinancialRequests(productRequestsResult.data || []);
      if (requestsResult.error) setMessage('Customer data loaded, but account requests could not be read: ' + requestsResult.error.message);
      else setAdminRequests(requestsResult.data || []);
      if (c.error) setMessage(c.error.message);
      else {
        const accounts = a.data || [];
        const accountsByUser = Object.fromEntries(accounts.map(row => [row.user_id, row]));
        let transactionsByAccount = {};
        if (accounts.length) {
          const tx = await supabase.from('account_ledger_entries').select('*').in('account_id', accounts.map(row => row.id)).order('created_at', {ascending:false}).limit(200);
          if (tx.error) setMessage('Account details loaded, but transaction history is not available to this admin account: ' + tx.error.message);
          else {
            transactionsByAccount = (tx.data || []).reduce((grouped, transaction) => {
              const key = transaction.account_id;
              if (!grouped[key]) grouped[key] = [];
              if (grouped[key].length < 5) grouped[key].push(transaction);
              return grouped;
            }, {});
          }
        }
        setCustomers((c.data || []).map(customer => {
          const customerAccount = accountsByUser[customer.user_id] || null;
          return {
            ...customer,
            account: customerAccount,
            recentTransactions: customerAccount ? (transactionsByAccount[customerAccount.id] || []) : []
          };
        }));
      }
      if (a.error) setMessage('Customer profiles loaded, but account details could not be read: ' + a.error.message);
      await loadSupportMessages();
    } else if (p.data?.approval_status === 'approved') {
      const a = await supabase.from('accounts').select('*').eq('user_id',uid).maybeSingle();
      if (a.error) setMessage('Your profile loaded, but account details could not be loaded: ' + a.error.message);
      if (!a.error) {
        setAccount(a.data);
        if (a.data) {
          const tx = await supabase.from('account_ledger_entries').select('*').eq('account_id',a.data.id).order('created_at',{ascending:false}).limit(500);
          if (!tx.error) { setAllTransactions(tx.data || []); setTransactions((tx.data || []).slice(0,10)); } else setMessage('Account loaded, but transaction history could not be loaded: ' + tx.error.message);
          const [goalsResult, productRequests, customerNoticeResult] = await Promise.all([
            supabase.from('customer_savings_goals').select('id,title,target_amount,saved_amount,target_date,status,created_at').eq('user_id',uid).order('created_at',{ascending:false}),
            fetchFinancialRequests(uid, 50),
            supabase.from('app_notifications').select('id,event_type,title,body,related_id,created_at,read_at').order('created_at',{ascending:false}).limit(100)
          ]);
          if (!goalsResult.error) setSavingsGoals(goalsResult.data || []); else setMessage('Savings goals need the latest database setup before they can be loaded.');
          if (!productRequests.error) setFinancialRequests(productRequests.data || []); else setMessage('Loan and investment applications need the latest database setup before they can be loaded.');
          if (!customerNoticeResult.error) setCustomerNotifications(customerNoticeResult.data || []);
          const requestRows = await supabase.from('account_requests').select('id,request_type,amount,currency,status,customer_note,beneficiary_name,admin_note,created_at,reviewed_at,authorization_status,authorization_issued_at,authorization_expires_at,authorization_verified_at').eq('account_id',a.data.id).order('created_at',{ascending:false}).limit(50);
          if (!requestRows.error) setAccountRequests(requestRows.data || []); else setMessage('Account loaded, but request history is unavailable: ' + requestRows.error.message);
          await loadSupportMessages();
        }
      }
    }
    } catch (error) {
      setMessage(error?.message || 'We could not load your dashboard. Please refresh and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function submitAuth(e) {
    e.preventDefault(); setBusy(true); setMessage('');
    try {
      if (!supabase) throw new Error('The Supabase connection is not configured.');
      if (mode === 'reset-password') {
        const { error } = await supabase.auth.updateUser({ password: form.password });
        if (error) throw error;
        setForm(current => ({...current, password:''}));
        await supabase.auth.signOut();
        setMode('login');
        setMessage('Your password has been changed. You can now log in with your new password.');
      } else if (mode === 'register') {
        const {data,error} = await supabase.auth.signUp({
          email:form.email, password:form.password,
          options:{data:{full_name:form.name, phone:form.phone, country_code:form.country_code, country:(countries.find(c=>c.country_code===form.country_code)?.country_name || '' )}}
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

  async function sendPasswordReset(e) {
    e.preventDefault(); setBusy(true); setMessage('');
    try {
      if (!supabase) throw new Error('The Supabase connection is not configured.');
      if (!form.email.trim()) throw new Error('Enter the email address linked to your account.');
      const { error } = await supabase.auth.resetPasswordForEmail(form.email.trim(), {
        redirectTo: window.location.origin
      });
      if (error) throw error;
      setMessage('If an account exists for that email, a password-reset link has been sent. Please check your inbox and spam folder.');
    } catch (err) {
      setMessage(err.message || 'We could not send the password-reset email. Please try again.');
    } finally { setBusy(false); }
  }

  async function approve(userId, status) {
    if (!supabase || !session?.access_token) return;
    setBusy(true); setMessage('');
    try {
      if (status === 'approved') {
        const response = await fetch('/api/admin-approve-customer', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session.access_token}`
          },
          body: JSON.stringify({ userId })
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || 'The customer could not be approved.');
        setMessage('Customer email confirmed and application approved.');
      } else {
        const {error} = await supabase.from('profiles').update({approval_status:status}).eq('user_id',userId);
        if (error) throw error;
        setMessage(`Application ${status}.`);
      }
      await loadDashboard();
    } catch (err) {
      setMessage(err.message || 'Something went wrong while reviewing this application.');
    } finally {
      setBusy(false);
    }
  }

  async function setCustomerAccountStatus(userId, nextStatus) {
    if (!supabase || !isAdmin || !['active','inactive'].includes(nextStatus)) return;
    const customer = customers.find(item => item.user_id === userId);
    if (!customer?.account) { setMessage('This customer does not have an account yet.'); return; }
    const action = nextStatus === 'active' ? 'activate' : 'deactivate';
    if (!window.confirm(`Are you sure you want to ${action} account ${customer.account.account_number}?`)) return;
    setBusy(true); setMessage('');
    try {
      const { error } = await supabase.rpc('admin_set_customer_account_status', {
        p_user_id: userId,
        p_status: nextStatus
      });
      if (error) throw error;
      setMessage(`Account ${customer.account.account_number} is now ${nextStatus}.`);
      await loadDashboard();
    } catch (error) {
      setMessage(error.message || 'The account status could not be changed.');
    } finally { setBusy(false); }
  }

  async function saveCustomerCountry(userId) {
    const countryCode = countryEdits[userId];
    if (!countryCode || !session?.access_token) { setMessage('Choose a country first.'); return; }
    setBusy(true); setMessage('');
    try {
      const response = await fetch('/api/admin-update-customer-country', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${session.access_token}` },
        body: JSON.stringify({ userId, countryCode })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'The country could not be saved.');
      setMessage(`Country saved: ${result.country}. Default account currency: ${result.currency}.`);
      await loadDashboard();
    } catch (err) {
      setMessage(err.message || 'The country could not be saved.');
    } finally { setBusy(false); }
  }

  function openCustomerRequest(type) {
    setRequestForm(current => ({...current,type,amount:'',note:'',beneficiary_name:'',beneficiary_bank:'',beneficiary_account_number:'',beneficiary_country:'',withdrawal_method:'International bank transfer',bank_swift_bic:'',beneficiary_iban:''}));
    setActiveMoneyAction(type);
    setMessage('');
    setTimeout(() => document.getElementById('customer-request-form')?.scrollIntoView({behavior:'smooth', block:'start'}), 0);
  }

  async function submitAccountRequest(e) {
    e.preventDefault();
    const amount = Number(requestForm.amount);
    if (!account || account.status !== 'active') { setMessage('An active account is required to submit a request.'); return; }
    if(requestForm.type==='withdrawal'&&(!requestForm.beneficiary_name.trim()||!requestForm.beneficiary_bank.trim()||!/^\d{6,34}$/.test(requestForm.beneficiary_account_number.trim())||!requestForm.beneficiary_country.trim())){setMessage('Complete beneficiary details and enter the reason for payment.');return;}
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000000) { setMessage('Enter a valid amount greater than zero.'); return; }
    setBusy(true); setMessage('');
    try {
      const { data: created, error } = await supabase.from('account_requests').insert({
        user_id: session.user.id, account_id: account.id, request_type: requestForm.type,
        amount, currency: account.currency, customer_note: requestForm.note.trim() || null,
        ...(requestForm.type==='withdrawal'?{beneficiary_name:requestForm.beneficiary_name.trim(),beneficiary_bank:requestForm.beneficiary_bank.trim(),beneficiary_account_number:requestForm.beneficiary_account_number.trim(),beneficiary_country:requestForm.beneficiary_country.trim(),withdrawal_method:requestForm.withdrawal_method,bank_swift_bic:requestForm.bank_swift_bic.trim()||null,beneficiary_iban:requestForm.beneficiary_iban.trim()||null}:{})
      }).select('id').single();
      if (error) throw error;
      setRequestForm({type:'deposit',amount:'',note:'',beneficiary_name:'',beneficiary_bank:'',beneficiary_account_number:'',beneficiary_country:'',withdrawal_method:'International bank transfer',bank_swift_bic:'',beneficiary_iban:''});
      setActiveMoneyAction(null);
      if (requestForm.type === 'withdrawal') {
        const submittedAt = new Date().toISOString();
        setAccountRequests(current=>[{id:created.id,request_type:'withdrawal',amount,currency:account.currency,status:'pending',customer_note:requestForm.note.trim()||null,created_at:submittedAt},...current]);
        setAuthorizationRequestId(created.id);
        setWithdrawalCodeInput('');
        setCustomerWithdrawalStages([]);
        setRequestForm({type:'deposit',amount:'',note:'',beneficiary_name:'',beneficiary_bank:'',beneficiary_account_number:'',beneficiary_country:'',withdrawal_method:'International bank transfer',bank_swift_bic:'',beneficiary_iban:''});
        setMessage('');
        const stages=await supabase.from('withdrawal_verification_stages').select('id,request_id,user_id,stage_number,status,attempts,issued_by,issued_at,verified_at,reviewed_by,reviewed_at,admin_note,created_at').eq('request_id',created.id).order('stage_number');
        if(stages.error) throw stages.error;
        setCustomerWithdrawalStages(stages.data||[]);
        if((stages.data||[]).length===0) setMessage('Your application was submitted, but the authorization code is not available yet. Please refresh or contact support.');
      } else {
        const refreshed = await supabase.from('account_requests').select('id,request_type,amount,currency,status,customer_note,admin_note,created_at,reviewed_at,authorization_status,authorization_issued_at,authorization_expires_at,authorization_verified_at').eq('account_id',account.id).order('created_at',{ascending:false}).limit(50);
        if (!refreshed.error) setAccountRequests(refreshed.data || []);
        setRequestForm({type:'deposit',amount:'',note:'',beneficiary_name:'',beneficiary_bank:'',beneficiary_account_number:'',beneficiary_country:'',withdrawal_method:'International bank transfer',bank_swift_bic:'',beneficiary_iban:''});
        setMessage('Your deposit request has been submitted to the administrator for review.');
      }
    } catch (error) { setMessage(error.message || 'Your request could not be submitted.'); }
    finally { setBusy(false); }
  }

  async function verifyWithdrawalAuthorizationCode(e){e.preventDefault();const stage=customerWithdrawalStages.filter(x=>x.request_id===authorizationRequestId).sort((a,b)=>a.stage_number-b.stage_number).find(x=>x.status!=='approved');const code=withdrawalCodeInput.trim().toUpperCase();if(!authorizationRequestId||!stage||!/^[A-Z0-9]{6,12}$/.test(code)){setMessage('Enter the 6–12 character code for the current stage.');return;}setBusy(true);setMessage('');try{const {data,error}=await supabase.rpc('verify_my_withdrawal_stage_code',{p_request_id:authorizationRequestId,p_stage_number:stage.stage_number,p_code:code});if(error)throw error;if(data!==true)throw new Error('The code is incorrect or this stage is not available. Contact support if a replacement is needed.');const refreshed=await supabase.from('withdrawal_verification_stages').select('id,request_id,user_id,stage_number,status,attempts,issued_by,issued_at,verified_at,reviewed_by,reviewed_at,admin_note,created_at').eq('request_id',authorizationRequestId).order('stage_number');if(refreshed.error)throw refreshed.error;setCustomerWithdrawalStages(refreshed.data||[]);setWithdrawalCodeInput('');setMessage('Code verified. Please wait for administrator review.');}catch(error){setMessage(error.message||'The stage code could not be verified.');}finally{setBusy(false);}}
  async function issueWithdrawalStageCode(requestId,stageNumber){const code=String(stageCodeDrafts[requestId+':'+stageNumber]||'').trim().toUpperCase();if(!/^[A-Z0-9]{6,12}$/.test(code)){setMessage('Enter a 6–12 character code.');return;}setBusy(true);setMessage('');try{const {error}=await supabase.rpc('admin_issue_withdrawal_stage_code',{p_request_id:requestId,p_stage_number:stageNumber,p_code:code});if(error)throw error;const {data,error:readError}=await supabase.from('withdrawal_verification_stages').select('id,request_id,user_id,stage_number,status,attempts,issued_by,issued_at,verified_at,reviewed_by,reviewed_at,admin_note,created_at').eq('request_id',requestId).order('stage_number');if(readError)throw readError;setAdminWithdrawalStages(rows=>[...rows.filter(x=>x.request_id!==requestId),...(data||[])]);setMessage('Stage code issued. Share it privately; it is single-use and has no time expiry.');}catch(error){setMessage(error.message||'Could not issue stage code.');}finally{setBusy(false);}}
  async function reviewWithdrawalStage(requestId,stageNumber,decision){setBusy(true);setMessage('');try{const {error}=await supabase.rpc('admin_review_withdrawal_stage',{p_request_id:requestId,p_stage_number:stageNumber,p_decision:decision,p_note:stageNotes[requestId+':'+stageNumber]||null});if(error)throw error;const {data,error:readError}=await supabase.from('withdrawal_verification_stages').select('id,request_id,user_id,stage_number,status,attempts,issued_by,issued_at,verified_at,reviewed_by,reviewed_at,admin_note,created_at').eq('request_id',requestId).order('stage_number');if(readError)throw readError;setAdminWithdrawalStages(rows=>[...rows.filter(x=>x.request_id!==requestId),...(data||[])]);setMessage(decision==='approved'?'Stage approved. The next stage is now unlocked.':'Stage rejected. Contact the customer with the review outcome.');}catch(error){setMessage(error.message||'Stage review could not be saved.');}finally{setBusy(false);}}

  async function issueWithdrawalAuthorizationCode(requestId) {
    if (!isAdmin || !supabase) return;
    const code = String(withdrawalCodeDrafts[requestId] || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{6,12}$/.test(code)) { setMessage('Enter a code containing 6–12 letters or numbers.'); return; }
    setBusy(true); setMessage('');
    try {
      const {data,error} = await supabase.rpc('admin_issue_withdrawal_authorization_code', {p_request_id:requestId,p_code:code,p_expires_in_minutes:null});
      if (error) throw error;
      setAdminRequests(rows=>rows.map(row=>row.id===requestId?{...row,authorization_status:'required',authorization_issued_at:new Date().toISOString(),authorization_expires_at:null,authorization_verified_at:null}:row));
      setIssuedWithdrawalCodes(current=>({...current,[requestId]:code}));
      setMessage('Authorization code issued. Copy and share it privately with the customer. It has no time expiry, remains single-use, and can be revoked or replaced by an administrator.');
    } catch (error) { setMessage(error.message || 'The authorization code could not be issued. Run the withdrawal authorization migration first.'); }
    finally { setBusy(false); }
  }

  async function revokeWithdrawalAuthorizationCode(requestId) {
    if (!isAdmin || !supabase) return;
    if (!window.confirm('Revoke this withdrawal authorization code? The customer will need a new code.')) return;
    setBusy(true); setMessage('');
    try {
      const {error} = await supabase.rpc('admin_revoke_withdrawal_authorization_code',{p_request_id:requestId});
      if (error) throw error;
      setAdminRequests(rows=>rows.map(row=>row.id===requestId?{...row,authorization_status:'required',authorization_issued_at:null,authorization_expires_at:null,authorization_verified_at:null}:row));
      setMessage('The withdrawal authorization code has been revoked.');
    } catch (error) { setMessage(error.message || 'The authorization code could not be revoked.'); }
    finally { setBusy(false); }
  }

  async function fundByAccountNumber(e) {
    e.preventDefault();
    const accountNumber = directFunding.accountNumber.trim();
    const amount = Number(directFunding.amount);
    if (!/^\d{12}$/.test(accountNumber)) { setMessage('Enter the customer’s 12-digit account number.'); return; }
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000000) { setMessage('Enter a valid funding amount greater than zero.'); return; }
    setBusy(true); setMessage('');
    try {
      const {data: target, error: lookupError} = await supabase.from('accounts').select('user_id,account_number,currency,status').eq('account_number', accountNumber).maybeSingle();
      if (lookupError) throw lookupError;
      if (!target) throw new Error('No customer account was found with that account number.');
      if (target.status !== 'active') throw new Error('This customer account is not active.');
      if (!window.confirm(`Confirm ${amount.toLocaleString()} ${target.currency} has already been received and verified for account ${target.account_number}? This will increase the real balance and create a permanent ledger entry.`)) return;
      const {error} = await supabase.rpc('admin_fund_customer_account', {p_user_id:target.user_id,p_amount:amount,p_note:'Administrator funding — payment received and verified'});
      if (error) throw error;
      setDirectFunding({accountNumber:'',amount:''});
      setMessage(`Account ${target.account_number} funded successfully. The balance and ledger have been updated.`);
      await loadDashboard();
    } catch (error) {
      setMessage(error.message || 'The customer account could not be funded.');
    } finally { setBusy(false); }
  }

  async function reviewAccountRequest(requestId, status) {
    if (!supabase) return;
    const selectedRequest = adminRequests.find(item => item.id === requestId);
    if (status === 'approved' && selectedRequest?.request_type === 'deposit' && !window.confirm(`Have you independently verified that ${Number(selectedRequest.amount).toLocaleString()} ${selectedRequest.currency} has actually been received? Approving will credit the customer's account and create a ledger entry.`)) return;
    if (status === 'approved' && selectedRequest?.request_type === 'withdrawal' && !window.confirm('Have you reviewed this withdrawal and confirmed that the payout will be completed separately? Approval records the review; the external payout must still be sent manually.')) return;
    setBusy(true); setMessage('');
    try {
      // Refresh the login token immediately before the protected server request.
      const { data: refreshed, error: refreshError } = await supabase.auth.refreshSession();
      if (refreshError || !refreshed?.session?.access_token) {
        throw new Error('Your session has expired. Please sign out and sign in again.');
      }
      setSession(refreshed.session);
      const response = await fetch('/api/admin-review-account-request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${refreshed.session.access_token}`
        },
        body: JSON.stringify({ requestId, status })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'The request could not be reviewed.');
      setMessage(status === 'approved' ? 'Request approved and processed. The account balance and transaction ledger have been updated. Any external bank payout must still be completed separately.' : 'Request rejected. No account balance was changed.');
      await loadDashboard();
    } catch (error) {
      setMessage(error.message || 'The request could not be reviewed.');
    } finally {
      setBusy(false);
    }
  }

  async function createSavingsGoal(e) {
    e.preventDefault();
    const target = Number(goalForm.target_amount);
    if (!session || !account || !goalForm.title.trim() || !Number.isFinite(target) || target <= 0) { setMessage('Enter a goal name and a target amount greater than zero.'); return; }
    setBusy(true); setMessage('');
    try {
      const {error} = await supabase.from('customer_savings_goals').insert({user_id:session.user.id,title:goalForm.title.trim(),target_amount:target,target_date:goalForm.target_date || null});
      if (error) throw error;
      setGoalForm({title:'',target_amount:'',target_date:''});
      const refreshed = await supabase.from('customer_savings_goals').select('id,title,target_amount,saved_amount,target_date,status,created_at').eq('user_id',session.user.id).order('created_at',{ascending:false});
      if (!refreshed.error) setSavingsGoals(refreshed.data || []);
      setMessage('Savings goal created. This tracker does not move money or change your account balance.');
    } catch(error) { setMessage(error.message || 'Savings goal could not be created.'); }
    finally { setBusy(false); }
  }

  async function updateSavingsProgress(goal) {
    const saved = Number(goalProgressDraft[goal.id]);
    if (!Number.isFinite(saved) || saved < 0 || saved > Number(goal.target_amount)) { setMessage('Enter a tracked savings amount between zero and the target amount.'); return; }
    setBusy(true); setMessage('');
    try {
      const {error} = await supabase.from('customer_savings_goals').update({saved_amount:saved,status:saved>=Number(goal.target_amount)?'completed':'active'}).eq('id',goal.id).eq('user_id',session.user.id);
      if (error) throw error;
      const refreshed = await supabase.from('customer_savings_goals').select('id,title,target_amount,saved_amount,target_date,status,created_at').eq('user_id',session.user.id).order('created_at',{ascending:false});
      if (!refreshed.error) setSavingsGoals(refreshed.data || []);
      setMessage('Savings tracker updated. This is a manual progress record and has not moved money.');
    } catch(error) { setMessage(error.message || 'Savings progress could not be updated.'); }
    finally { setBusy(false); }
  }

  async function deleteSavingsGoal(goal) {
    if (!session?.user?.id || !supabase) return;
    if (!window.confirm(`Delete the savings goal “${goal.title}”? This only removes the tracker and does not affect your account balance.`)) return;
    setBusy(true); setMessage('');
    try {
      const {error} = await supabase.from('customer_savings_goals').delete().eq('id',goal.id).eq('user_id',session.user.id);
      if (error) throw error;
      setSavingsGoals(current => current.filter(item => item.id !== goal.id));
      setGoalProgressDraft(current => { const next = {...current}; delete next[goal.id]; return next; });
      setMessage('Savings goal deleted. Your account balance was not changed.');
    } catch(error) { setMessage(error.message || 'Savings goal could not be deleted.'); }
    finally { setBusy(false); }
  }

  async function submitFinancialRequest(e) {
    e.preventDefault();
    const amount = Number(financialRequestForm.amount);
    if (!account || account.status !== 'active' || !Number.isFinite(amount) || amount <= 0 || amount > 1000000000) { setMessage('Enter a valid amount and make sure your account is active.'); return; }
    setBusy(true); setMessage('');
    try {
      const {error} = await supabase.from('customer_financial_requests').insert({user_id:session.user.id,account_id:account.id,request_type:financialRequestForm.type,amount,currency:account.currency,purpose:financialRequestForm.purpose.trim() || null});
      if (error) throw error;
      setFinancialRequestForm({type:financialRequestForm.type,amount:'',purpose:''});
      const refreshed = await fetchFinancialRequests(session.user.id, 50);
      if (!refreshed.error) setFinancialRequests(refreshed.data || []);
      setMessage(`${financialRequestForm.type==='loan'?'Loan':'Investment'} application submitted for administrator review. No funds have been deducted or credited.`);
    } catch(error) { setMessage(error.message || 'Your application could not be submitted. Run the latest Supabase setup if this feature is not available yet.'); }
    finally { setBusy(false); }
  }

  async function reviewFinancialRequest(requestId, status) {
    if (!isAdmin || !['approved','rejected'].includes(status)) return;
    const selected = financialRequests.find(item => item.id === requestId);
    if (!selected) { setMessage('Application not found. Refresh the dashboard and try again.'); return; }
    if (status === 'approved') {
      const action = selected.request_type === 'loan'
        ? 'approve the loan application without disbursing funds yet'
        : 'approve the investment and deduct the funding amount from the customer balance';
      if (!window.confirm('Confirm that you want to ' + action + '? ' + (selected.request_type === 'loan' ? 'A separate disbursement action will be required to credit the customer.' : 'This creates a permanent ledger entry.'))) return;
    }
    setBusy(true); setMessage('');
    try {
      const note = status === 'approved'
        ? (selected.request_type === 'loan' ? 'Loan application approved. Disbursement is pending separate administrator action.' : 'Investment approved and amount deducted from the customer account.')
        : 'Application declined by administrator. No funds were moved.';
      const {data,error} = await supabase.rpc('admin_review_customer_financial_request',{p_request_id:requestId,p_status:status,p_admin_note:note});
      if (error) throw error;
      if (data !== true) throw new Error('This application has already been reviewed. Refresh to see its current status.');
      await loadDashboard();
      setMessage(status === 'approved'
        ? (selected.request_type === 'loan' ? 'Loan application approved. No money has been credited yet; use the separate Disburse action after final checks.' : 'Investment approved. The amount has been deducted and recorded in the customer ledger.')
        : 'Application rejected. No account balance was changed.');
    } catch(error) { setMessage(error.message || 'Application could not be reviewed.'); }
    finally { setBusy(false); }
  }

  async function disburseCustomerLoan(requestId) {
    if (!isAdmin) return;
    const selected = financialRequests.find(item => item.id === requestId);
    if (!selected || selected.request_type !== 'loan' || selected.status !== 'approved' || selected.disbursement_status !== 'pending') {
      setMessage('This loan is not currently awaiting disbursement. Refresh the dashboard and check its status.');
      return;
    }
    if (!window.confirm('Disburse ' + Number(selected.amount).toLocaleString() + ' ' + selected.currency + ' to the customer account now? This will credit the balance and create a permanent ledger entry.')) return;
    setBusy(true); setMessage('');
    try {
      const {data,error} = await supabase.rpc('admin_disburse_customer_loan',{p_request_id:requestId});
      if (error) throw error;
      if (data !== true) throw new Error('The loan was not disbursed. Refresh and verify its current status.');
      await loadDashboard();
      setMessage('Loan disbursed successfully. The customer account was credited and the ledger entry recorded.');
    } catch(error) { setMessage(error.message || 'Loan disbursement failed.'); }
    finally { setBusy(false); }
  }

  function downloadStatement() {
    const rows = (allTransactions || []).filter(item => {
      const date = item.created_at ? new Date(item.created_at).toISOString().slice(0,10) : '';
      return (!statementFrom || date >= statementFrom) && (!statementTo || date <= statementTo);
    });
    if (statementFrom && statementTo && statementFrom > statementTo) { setMessage('The start date must be earlier than the end date.'); return; }
    if (!rows.length) { setMessage('There are no posted ledger transactions to include in a statement yet.'); return; }
    const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
    const currency = escapeHtml(account?.currency || '');
    const money = value => Number(value || 0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});
    const bodyRows = rows.map(item => {
      const type = String(item.entry_type || item.type || '').toLowerCase();
      const credit = type === 'credit' || type === 'deposit';
      const date = item.created_at ? new Date(item.created_at).toLocaleString() : '—';
      return `<tr><td>${escapeHtml(date)}</td><td>${escapeHtml(item.description || 'Account transaction')}</td><td>${credit?'Credit':'Debit'}</td><td class="amount ${credit?'credit':'debit'}">${credit?'+':'−'}${escapeHtml(money(item.amount))} ${currency}</td><td>${escapeHtml(item.reference || item.id || '—')}</td></tr>`;
    }).join('');
    const popup = window.open('', '_blank', 'width=1000,height=760');
    if (!popup) { setMessage('Allow pop-ups for this site to prepare your printable PDF statement.'); return; }
    popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Prime Crest Banking — Account Statement</title><style>
      @page{size:A4;margin:18mm}*{box-sizing:border-box}body{font:12px Arial,sans-serif;color:#17283e;margin:0}
      header{border-bottom:3px solid #c5a65d;padding-bottom:16px;margin-bottom:20px}h1{font-size:22px;margin:0 0 5px}
      .muted{color:#687487}.summary{display:flex;gap:28px;margin:20px 0;padding:14px;background:#f5f7fa;border:1px solid #e1e6ed}
      .summary div{display:grid;gap:5px}.summary b{font-size:15px}table{width:100%;border-collapse:collapse;margin-top:16px}
      th,td{padding:9px 7px;border-bottom:1px solid #e5e9ef;text-align:left;vertical-align:top}th{background:#17283e;color:#fff;font-size:10px;text-transform:uppercase}
      .amount{white-space:nowrap;font-weight:700}.credit{color:#167447}.debit{color:#a33b32}
      footer{margin-top:24px;padding-top:12px;border-top:1px solid #dce2e9;color:#687487;font-size:10px}
      @media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
      </style></head><body><header><h1>Prime Crest Banking</h1><div class="muted">Official account statement · Generated ${escapeHtml(new Date().toLocaleString())}</div></header>
      <h2>Account activity</h2><div class="summary"><div><span class="muted">Account holder</span><b>${escapeHtml(session?.user?.email || 'Customer')}</b></div>
      <div><span class="muted">Account number</span><b>${escapeHtml(account?.account_number || '—')}</b></div>
      <div><span class="muted">Current balance</span><b>${currency} ${escapeHtml(money(account?.balance))}</b></div>
      <div><span class="muted">Posted entries</span><b>${rows.length}</b></div></div>
      <p class="muted">This statement includes posted ledger entries only. Pending requests are not shown as completed transactions.</p>
      <table><thead><tr><th>Date</th><th>Description</th><th>Type</th><th>Amount</th><th>Reference</th></tr></thead><tbody>${bodyRows}</tbody></table>
      <footer>Generated electronically by Prime Crest Banking. Verify transaction references against your account history.</footer>
      <script>window.onload=()=>setTimeout(()=>window.print(),250);<\/script></body></html>`);
    popup.document.close();
    setMessage('Your statement is ready. Choose “Save as PDF” in the print options to save it as a PDF file.');
  }

  async function changePassword(e) {
    e.preventDefault();
    const formElement = e.currentTarget;
    const password = formElement.elements.newPassword.value;
    if (password.length < 8) { setMessage('Use at least 8 characters for your new password.'); return; }
    setBusy(true); setMessage('');
    try { const {error} = await supabase.auth.updateUser({password}); if (error) throw error; formElement.reset(); setMessage('Your password has been updated.'); }
    catch(error) { setMessage(error.message || 'Password could not be updated.'); }
    finally { setBusy(false); }
  }

  async function loadSupportMessages() {
    if (!supabase || !session) return;
    const admin = profile?.role === 'admin' && profile?.approval_status === 'approved';
    let query = supabase.from('support_messages').select('id,user_id,sender_role,message,created_at').order('created_at',{ascending:true}).limit(500);
    if (!admin) query = query.eq('user_id', session.user.id);
    const {data,error} = await query;
    if (error) { setMessage('Support chat could not be loaded: ' + error.message); return; }
    const rows = data || []; setSupportMessages(rows);
    if (admin && !selectedChatUser && rows.length) setSelectedChatUser(rows[0].user_id);
  }

  async function sendSupportMessage(e) {
    e.preventDefault(); const body = chatDraft.trim(); if (!body || !session) return;
    const admin = profile?.role === 'admin' && profile?.approval_status === 'approved';
    const recipient = admin ? selectedChatUser : session.user.id;
    if (!recipient) { setMessage('Choose a customer conversation first.'); return; }
    setBusy(true);
    try {
      const {error} = await supabase.from('support_messages').insert({user_id:recipient,sender_role:admin?'admin':'customer',message:body});
      if (error) throw error; setChatDraft(''); await loadSupportMessages();
    } catch (error) { setMessage('Message could not be sent: ' + (error.message || 'Please try again.')); }
    finally { setBusy(false); }
  }

  useEffect(() => {
    if (!session || !profile) return;
    const timer = setInterval(() => { loadSupportMessages(); }, 5000);
    return () => clearInterval(timer);
  }, [session, profile, selectedChatUser]);
  async function refreshAdminSession() {
    if (!isAdmin || !supabase) return;
    setBusy(true); setMessage('');
    try {
      const {data,error} = await supabase.auth.refreshSession();
      if (error || !data?.session) throw error || new Error('The administrator session could not be refreshed.');
      setSession(data.session);
      setMessage('Administrator session refreshed successfully.');
    } catch (error) { setMessage(error.message || 'Session refresh failed.'); }
    finally { setBusy(false); }
  }

  async function signOutAllAdminSessions() {
    if (!isAdmin || !supabase) return;
    if (!window.confirm('Sign out this administrator account from all devices, including this session? You will need to sign in again.')) return;
    setBusy(true);
    try {
      const {error} = await supabase.auth.signOut({scope:'global'});
      if (error) throw error;
      setSession(null); setProfile(null); setAccount(null); setTransactions([]); setMode('admin-login');
      setMessage('This administrator account has been signed out on all devices.');
    } catch (error) { setMessage(error.message || 'Could not sign out all sessions.'); }
    finally { setBusy(false); }
  }

  async function logout() {
    if (supabase) await supabase.auth.signOut();
    setAccount(null); setTransactions([]); setProfile(null); setMode('home');
  }

  const isAdmin = profile?.role === 'admin' && profile?.approval_status === 'approved';
  const unreadSupportCount = isAdmin ? 0 : supportMessages.filter(item => item.sender_role === 'admin' && new Date(item.created_at).getTime() > supportLastReadAt).length;

  useEffect(() => {
    if (!session?.user?.id) { setSupportLastReadAt(0); return; }
    try { setSupportLastReadAt(Number(localStorage.getItem(`prime-crest-support-read-${session.user.id}`) || 0)); }
    catch { setSupportLastReadAt(0); }
  }, [session?.user?.id]);

  function openSupportChat() {
    const readAt = Date.now();
    setSupportLastReadAt(readAt);
    try { if (session?.user?.id) localStorage.setItem(`prime-crest-support-read-${session.user.id}`, String(readAt)); } catch {}
    setChatOpen(true);
    loadSupportMessages();
  }
  useEffect(() => {
    if (!isAdmin || !supabase) return;
    let refreshing = false;
    const refreshAdminCustomers = async () => {
      if (refreshing) return;
      refreshing = true;
      try {
        const [profilesResult, accountsResult, pendingResult] = await Promise.all([
          supabase.from('profiles').select('user_id,full_name,email,phone,country_code,role,approval_status,created_at').order('created_at',{ascending:false}).limit(100),
          supabase.from('accounts').select('id,user_id,account_number,currency,balance,status'),
          supabase.from('profiles').select('user_id,full_name,email,phone,country_code,approval_status,created_at').eq('approval_status','pending').order('created_at')
        ]);
        if (profilesResult.error) throw profilesResult.error;
        if (accountsResult.error) throw accountsResult.error;
        if (pendingResult.error) throw pendingResult.error;
        const accounts = accountsResult.data || [];
        const accountsByUser = Object.fromEntries(accounts.map(row => [row.user_id, row]));
        let transactionsByAccount = {};
        if (accounts.length) {
          const ledgerResult = await supabase.from('account_ledger_entries').select('*').in('account_id',accounts.map(row => row.id)).order('created_at',{ascending:false}).limit(200);
          if (ledgerResult.error) throw ledgerResult.error;
          transactionsByAccount = (ledgerResult.data || []).reduce((grouped, transaction) => {
            if (!grouped[transaction.account_id]) grouped[transaction.account_id] = [];
            if (grouped[transaction.account_id].length < 5) grouped[transaction.account_id].push(transaction);
            return grouped;
          }, {});
        }
        setCustomers((profilesResult.data || []).map(customer => {
          const customerAccount = accountsByUser[customer.user_id] || null;
          return {...customer, account:customerAccount, recentTransactions:customerAccount ? (transactionsByAccount[customerAccount.id] || []) : []};
        }));
        setPending(pendingResult.data || []);
      } catch (error) {
        setMessage('Admin customer records could not be refreshed: ' + (error.message || 'Please try again.'));
      } finally {
        refreshing = false;
      }
    };
    refreshAdminCustomers();
    const timer = setInterval(refreshAdminCustomers, 15000);
    return () => clearInterval(timer);
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin || !supabase) return;
    const refreshRequests = async () => {
      const [notificationResult, financialResult] = await Promise.all([
        supabase.from('app_notifications').select('id,event_type,title,body,related_id,created_at,read_at').order('created_at',{ascending:false}).limit(100),
        fetchFinancialRequests(null, 200)
      ]);
      if (!notificationResult.error) setAdminNotifications(notificationResult.data || []);
      if (!financialResult.error) setFinancialRequests(financialResult.data || []);
      const { data, error } = await supabase.from('account_requests')
        .select('id,user_id,account_id,request_type,amount,currency,status,customer_note,admin_note,created_at,authorization_status,authorization_issued_at,authorization_expires_at,authorization_verified_at,beneficiary_name,beneficiary_bank,beneficiary_account_number,beneficiary_country,withdrawal_method,bank_swift_bic,beneficiary_iban')
        .order('created_at',{ascending:false}).limit(200);
      if (!error) setAdminRequests(data || []);const stageResult=await supabase.from('withdrawal_verification_stages').select('id,request_id,user_id,stage_number,status,attempts,issued_by,issued_at,verified_at,reviewed_by,reviewed_at,admin_note,created_at').order('request_id').order('stage_number');if(!stageResult.error)setAdminWithdrawalStages(stageResult.data||[]);
    };
    refreshRequests();
    const timer = setInterval(refreshRequests, 7000);
    return () => clearInterval(timer);
  }, [isAdmin]);
  useEffect(() => {
    if (!session || !profile || isAdmin || profile.approval_status !== 'approved' || !supabase) return;
    let refreshing = false;
    const refreshCustomerAccount = async () => {
      if (refreshing) return;
      refreshing = true;
      try {
        // Look up by owner, not by the currently cached account ID. This also
        // detects an account created after the customer first opened the dashboard.
        const accountResult = await supabase.from('accounts').select('*').eq('user_id',session.user.id).maybeSingle();
        if (accountResult.error) throw accountResult.error;
        const currentAccount = accountResult.data || null;
        setAccount(currentAccount);
        if (!currentAccount) {
          setTransactions([]);
          setAccountRequests([]);
          return;
        }
        const [requestResult, transactionResult] = await Promise.all([
          supabase.from('account_requests').select('id,request_type,amount,currency,status,customer_note,admin_note,created_at,reviewed_at,authorization_status,authorization_issued_at,authorization_expires_at,authorization_verified_at').eq('account_id',currentAccount.id).order('created_at',{ascending:false}).limit(50),
          supabase.from('account_ledger_entries').select('*').eq('account_id',currentAccount.id).order('created_at',{ascending:false}).limit(500)
        ]);
        if (requestResult.error) throw requestResult.error;
        if (transactionResult.error) throw transactionResult.error;
        setAccountRequests(requestResult.data || []);const withdrawalIds=(requestResult.data||[]).filter(x=>x.request_type==='withdrawal').map(x=>x.id);if(withdrawalIds.length){const sr=await supabase.from('withdrawal_verification_stages').select('id,request_id,user_id,stage_number,status,attempts,issued_by,issued_at,verified_at,reviewed_by,reviewed_at,admin_note,created_at').in('request_id',withdrawalIds).order('stage_number');if(!sr.error)setCustomerWithdrawalStages(sr.data||[]);}
        setAllTransactions(transactionResult.data || []);
        setTransactions((transactionResult.data || []).slice(0,10));
        const [goalsResult, productRequests, customerNoticeResult] = await Promise.all([
          supabase.from('customer_savings_goals').select('id,title,target_amount,saved_amount,target_date,status,created_at').eq('user_id',session.user.id).order('created_at',{ascending:false}),
          supabase.from('customer_financial_requests').select('id,request_type,amount,currency,purpose,status,admin_note,created_at').eq('user_id',session.user.id).order('created_at',{ascending:false}).limit(50),
          supabase.from('app_notifications').select('id,event_type,title,body,related_id,created_at,read_at').order('created_at',{ascending:false}).limit(100)
        ]);
        if (!goalsResult.error) setSavingsGoals(goalsResult.data || []);
        if (!productRequests.error) setFinancialRequests(productRequests.data || []);
        if (!customerNoticeResult.error) setCustomerNotifications(customerNoticeResult.data || []);
      } catch (error) {
        setMessage('Account information could not be refreshed: ' + (error.message || 'Please try again.'));
      } finally {
        refreshing = false;
      }
    };
    refreshCustomerAccount();
    const timer = setInterval(refreshCustomerAccount, 5000);
    return () => clearInterval(timer);
  }, [session, profile, isAdmin]);

  const nowForActivity = new Date();
  const monthlyActivity = Array.from({length:6},(_,index)=>{
    const monthDate = new Date(nowForActivity.getFullYear(),nowForActivity.getMonth()-(5-index),1);
    const monthRows = allTransactions.filter(item=>{const d=new Date(item.created_at);return d.getFullYear()===monthDate.getFullYear()&&d.getMonth()===monthDate.getMonth();});
    return {label:monthDate.toLocaleDateString(undefined,{month:'short'}),income:monthRows.filter(item=>String(item.entry_type||item.type||'').toLowerCase()==='credit').reduce((sum,item)=>sum+Number(item.amount||0),0),spending:monthRows.filter(item=>String(item.entry_type||item.type||'').toLowerCase()==='debit').reduce((sum,item)=>sum+Number(item.amount||0),0)};
  });
  const monthlyMaximum = Math.max(1,...monthlyActivity.flatMap(item=>[item.income,item.spending]));
  const filteredCustomers = customers.filter(customer => {
    const query = customerSearch.trim().toLowerCase();
    if (!query) return true;
    const countryName = countries.find(country => country.country_code === customer.country_code)?.country_name || customer.country_code || '';
    const searchable = [customer.full_name, customer.email, customer.phone, countryName, customer.account?.account_number, customer.account?.currency, customer.approval_status].filter(Boolean).join(' ').toLowerCase();
    return searchable.includes(query);
  });

  if (!isSupabaseConfigured) return <main className="shell">
    <header className="top"><div className="brand">{siteSettings.site_name.toUpperCase()}</div></header>
    <section className="hero"><p className="eyebrow">TRADE WITH CLARITY</p><h1>{siteSettings.welcome_message || 'Welcome to Prime Crest Banking'}</h1>
      <p>Explore a modern customer experience for market information, account applications and support.</p>
      <div className="notice"><b>Setup required</b><br/>Add the Supabase project URL and publishable key in Vercel environment variables before registration and login can work.</div>
    </section><footer>© Prime Crest Banking · Website platform</footer></main>;

  if (authorizationRequestId && !isAdmin) {
    const request = accountRequests.find(item => item.id === authorizationRequestId) || {};
    const stages = customerWithdrawalStages.filter(item => item.request_id === authorizationRequestId).sort((a,b)=>a.stage_number-b.stage_number);
    const stage = stages.find(item => item.status !== 'approved');
    return <main className="shell withdrawal-authorization-page" style={{minHeight:'100vh',padding:'24px 16px',background:'var(--page-bg, #f7f3eb)'}}>
      <header className="top" style={{maxWidth:760,margin:'0 auto 28px'}}>
        <div className="brand-lockup"><div className="bank-mark" aria-hidden="true"><svg viewBox="0 0 40 40"><path d="M20 3 35 9v10c0 9-6 15-15 18C11 34 5 28 5 19V9L20 3Z" fill="none" stroke="currentColor" strokeWidth="2.4"/><path d="M12 17h16M14 17v10m6-10v10m6-10v10M11 28h18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg></div><div className="brand">{siteSettings.site_name.toUpperCase()}<small>{siteSettings.tagline.toUpperCase()}</small></div></div>
      </header>
      <section className="customer-info-card feature-panel" style={{maxWidth:620,margin:'36px auto',padding:'30px 24px'}}>
        <p className="eyebrow">WITHDRAWAL REQUEST</p>
        <h1 style={{marginTop:6}}>Authorization code</h1>
        <p className="customer-disclaimer">Your withdrawal request has been submitted. This is the authorization page for your request.</p>
        <div className="customer-account-details" style={{margin:'22px 0'}}>
          <div><small>Withdrawal amount</small><b>{Number(request.amount||0).toLocaleString()} {request.currency||account?.currency||''}</b></div>
          <div><small>Reason for payment</small><b>{request.customer_note?.trim() || 'Not provided'}</b></div>
        </div>
        {!stage && stages.length === 12 ? <div className="notice"><b>Authorization checks completed</b><p>Your request is waiting for final administrator review.</p></div> : stage?.status === 'code_issued' ? <form className="request-form" onSubmit={verifyWithdrawalAuthorizationCode}>
          <label>Authorization code<input type="text" autoComplete="one-time-code" maxLength="12" minLength="6" required value={withdrawalCodeInput} onChange={e=>setWithdrawalCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,12))} placeholder="Enter the code shared privately"/></label>
          <button type="submit" disabled={busy||withdrawalCodeInput.length<6}>{busy?'Verifying…':'Submit authorization code'}</button>
        </form> : <div className="notice" role="status"><b>Authorization code</b><p>{stage?.status==='verified'?'Your code has been verified. Please wait for administrator review.':stage?.status==='rejected'?'This authorization step needs administrator attention. Please contact support.':'Your request is submitted. The administrator will issue the authorization code here.'}</p></div>}
        {message && <p role="status" className="customer-disclaimer">{message}</p>}
        <button type="button" className="small secondary" style={{marginTop:20}} onClick={()=>{setAuthorizationRequestId('');setWithdrawalCodeInput('');setMessage('');}}>Back to dashboard</button>
      </section>
    </main>;
  }

  return <main className="shell">
    <header className="top">
      <div className="brand-lockup">
        <button type="button" className="menu-toggle" aria-label="Open navigation menu" aria-expanded={menuOpen} onClick={()=>setMenuOpen(open=>!open)}><span></span><span></span><span></span></button>
        {siteSettings.logo_url ? <img className="brand-logo" src={siteSettings.logo_url} alt={siteSettings.site_name + ' logo'}/> : <div className="bank-mark" aria-hidden="true"><svg viewBox="0 0 40 40"><path d="M20 3 35 9v10c0 9-6 15-15 18C11 34 5 28 5 19V9L20 3Z" fill="none" stroke="currentColor" strokeWidth="2.4"/><path d="M12 17h16M14 17v10m6-10v10m6-10v10M11 28h18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg></div>}
        <div className="brand">{siteSettings.site_name.toUpperCase()}<small>{siteSettings.tagline.toUpperCase()}</small></div>
      </div>

    </header>
    {session && busy && !profile && <section className="panel" role="status" aria-live="polite" style={{maxWidth:520,margin:'48px auto',textAlign:'center',padding:'48px 24px'}}>
      <div className="bank-mark" aria-hidden="true" style={{margin:'0 auto 20px'}}><svg viewBox="0 0 40 40"><path d="M20 3 35 9v10c0 9-6 15-15 18C11 34 5 28 5 19V9L20 3Z" fill="none" stroke="currentColor" strokeWidth="2.4"/><path d="M12 17h16M14 17v10m6-10v10m6-10v10M11 28h18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg></div>
      <p className="eyebrow">PRIME CREST BANKING</p>
      <h2 style={{marginBottom:8}}>Welcome back{session.user?.user_metadata?.full_name ? ', ' + session.user.user_metadata.full_name.split(' ')[0] : ''}!</h2>
      <p>Good to have you with us. We're preparing your account dashboard.</p>
      <span className="loading-indicator" aria-hidden="true">Please wait…</span>
    </section>}
    {menuOpen && <><button className="drawer-scrim" aria-label="Close navigation menu" onClick={()=>setMenuOpen(false)}></button><aside className="bank-drawer" aria-label="Main navigation">
      <div className="drawer-heading">{siteSettings.logo_url ? <img className="brand-logo drawer-brand-logo" src={siteSettings.logo_url} alt=""/> : <div className="bank-mark"><svg viewBox="0 0 40 40"><path d="M20 3 35 9v10c0 9-6 15-15 18C11 34 5 28 5 19V9L20 3Z" fill="none" stroke="currentColor" strokeWidth="2.4"/><path d="M12 17h16M14 17v10m6-10v10m6-10v10M11 28h18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg></div>}<div><b>{siteSettings.site_name.toUpperCase()}</b><small>{siteSettings.tagline.toUpperCase()}</small></div><button className="drawer-close" onClick={()=>setMenuOpen(false)} aria-label="Close menu">Close</button></div>
      <p className="drawer-label">MENU</p>
      {!session ? <><button className="drawer-link" onClick={()=>{setMode('home');setMenuOpen(false)}}>⌂ <span>Home</span></button><button className="drawer-link" onClick={()=>{setMode('register');setMenuOpen(false)}}>＋ <span>Create an account</span></button><button className="drawer-link" onClick={()=>{setMode('login');setMenuOpen(false)}}>↪ <span>Login</span></button></> :
      isAdmin && window.location.pathname.replace(/\/+$/, '') === '/admin' ? <><button className="drawer-link" onClick={()=>{document.getElementById('admin-dashboard')?.scrollIntoView({behavior:'smooth'});setMenuOpen(false)}}>⌂ <span>Dashboard overview</span></button><button className="drawer-link" onClick={()=>{document.getElementById('admin-applications')?.scrollIntoView({behavior:'smooth'});setMenuOpen(false)}}>▤ <span>Applications</span></button><button className="drawer-link" onClick={()=>{document.getElementById('admin-funding')?.scrollIntoView({behavior:'smooth'});setMenuOpen(false)}}>＋ <span>Fund customer</span></button><button className="drawer-link" onClick={()=>{document.getElementById('admin-customers')?.scrollIntoView({behavior:'smooth'});setMenuOpen(false)}}>♙ <span>Customer profiles</span></button><button className="drawer-link" onClick={()=>{document.getElementById('admin-requests')?.scrollIntoView({behavior:'smooth'});setMenuOpen(false)}}>⇄ <span>Customer requests</span></button><button className="drawer-link" onClick={()=>{document.getElementById('admin-support')?.scrollIntoView({behavior:'smooth'});setMenuOpen(false)}}><span className="chat-menu-icon" aria-hidden="true">▱<i></i></span> <span>Live chat support</span></button></> :
      <><button className="drawer-link" onClick={()=>{document.querySelector('.customer-dashboard')?.scrollIntoView({behavior:'smooth'});setMenuOpen(false)}}>⌂ <span>My dashboard</span></button><button className="drawer-link" onClick={()=>{document.getElementById('customer-account-details')?.scrollIntoView({behavior:'smooth'});setMenuOpen(false)}}>▣ <span>Accounts overview</span></button><button className="drawer-link" onClick={()=>{setMessage('Investment and withdrawal services will be handled separately.');setMenuOpen(false)}}>＋ <span>Services</span></button><button className="drawer-link" onClick={()=>{document.getElementById('customer-activity')?.scrollIntoView({behavior:'smooth'});setMenuOpen(false)}}>↔ <span>Account activity</span></button><button className="drawer-link" onClick={()=>{openSupportChat();setMenuOpen(false)}}><span className="chat-menu-icon" aria-hidden="true">▱<i></i></span> <span>Live chat support</span></button></>}
      <div className="drawer-tools">
        {session && <button className="drawer-tool" type="button" onClick={()=>{loadDashboard();setMenuOpen(false)}} disabled={busy}><span>↻</span> Refresh</button>}
        <button className="drawer-tool" type="button" onClick={()=>{setTheme(current=>current==='dark'?'light':'dark')}}><span>{theme==='dark'?'☀':'☾'}</span> {theme==='dark'?'Light mode':'Dark mode'}</button>
        {session && <button className="drawer-tool drawer-signout" type="button" onClick={()=>{setMenuOpen(false);logout()}}><span>↪</span> Sign out</button>}
      </div>
      <div className="drawer-bottom"><span className="drawer-secure-dot"></span> Secure account access</div>
    </aside></>}

    {!session && mode === 'home' && <>
      <section className="hero hero-showcase"><div className="hero-copy"><p className="eyebrow">MARKETS · OPPORTUNITY · CLARITY</p>
        <h1>See the markets.<br/>Shape your next move.</h1>
        <p>A refined international customer experience for account applications, market insights and account support.</p>
        <div className="actions"><button onClick={()=>setMode('register')}>Create an account</button>
          <button className="secondary" onClick={()=>setMode('login')}>Login</button></div></div>
        <div className="hero-visual"><div className="market-chip">MARKET OVERVIEW <span>ILLUSTRATIVE</span></div><div className="chart-value">Market movement</div><svg viewBox="0 0 520 210" role="img" aria-label="Illustrative rising market line chart"><defs><linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#d6b46e" stopOpacity=".34"/><stop offset="1" stopColor="#d6b46e" stopOpacity="0"/></linearGradient></defs><path d="M0 170 L48 150 L92 160 L140 112 L188 126 L235 82 L280 98 L326 55 L370 74 L415 35 L470 48 L520 12 L520 210 L0 210Z" fill="url(#chartFill)"/><polyline points="0,170 48,150 92,160 140,112 188,126 235,82 280,98 326,55 370,74 415,35 470,48 520,12" fill="none" stroke="#e0bd73" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/><g stroke="#ffffff" opacity=".12"><path d="M0 50H520M0 105H520M0 160H520"/></g></svg><div className="chart-foot"><span>Market insight</span><span>Illustrative visual · not live prices</span></div></div>
      </section>
      <section className="people-feature"><div className="people-photo" role="img" aria-label="Investment professionals reviewing market information"/><div><p className="eyebrow">A PROFESSIONAL CUSTOMER EXPERIENCE</p><h2>Information, insight and support in one place.</h2><p>Explore market themes and manage your customer account through a clear, considered interface.</p></div></section>
      <section className="cards"><article><b>Global markets</b><p>Explore foreign exchange, shares, indices and commodities through market information.</p></article>
        <article><b>Your account journey</b><p>Apply, complete review and access your account after approval.</p></article>
        <article><b>Account support</b><p>Keep account information and assistance together in your customer workspace.</p></article></section>
    </>}

    {!session && mode !== 'home' && mode !== 'reset-password' && <section className="panel">
      <button className="back" onClick={()=>{setMode('home');setMessage('');}}>← Back</button>
      <p className="eyebrow">{mode === 'admin-login' ? 'SECURE ADMINISTRATOR ACCESS' : 'CUSTOMER ACCESS'}</p>
      <h2>{mode==='register'?'Create an account':mode==='admin-login'?'Administrator login':mode==='forgot-password'?'Reset your password':'Welcome back'}</h2>
      {mode === 'forgot-password' ? <form onSubmit={sendPasswordReset}>
        <p>Enter the email address you used to register. We will send you a secure link to choose a new password.</p>
        <label>Email address<input type="email" required autoComplete="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></label>
        <button disabled={busy}>{busy?'Sending…':'Send reset link'}</button>
      </form> : <form onSubmit={submitAuth}>
        {mode==='register' && <><label>Full name<input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
          <label>Phone number<input required value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})}/></label>
          <label>Country<select required value={form.country_code} onChange={e=>setForm({...form,country_code:e.target.value})}><option value="">Select your country</option>{[...countries].sort((a,b)=>a.country_code==='US'?-1:b.country_code==='US'?1:a.country_name.localeCompare(b.country_name)).map(country=><option key={country.country_code} value={country.country_code}>{country.country_name}</option>)}</select></label>
          <div className="currency-preview"><span>Automatically assigned account currency</span><strong>{selectedCurrency ? `${selectedCurrency.currency_code} — ${selectedCurrency.currency_name}` : 'Select a country to see its currency'}</strong></div></>}
        <label>Email address<input type="email" required autoComplete="username" value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></label>
        {mode !== 'forgot-password' && <><label>Password<input type="password" minLength="8" required autoComplete={mode==='register'?'new-password':'current-password'} value={form.password} onChange={e=>setForm({...form,password:e.target.value})}/></label>
        <button disabled={busy || (mode==='register' && (!form.country_code || !selectedCurrency))}>{busy ? (mode==='login' ? 'Welcome back…' : 'Please wait…') : mode==='register' ? 'Submit application' : mode==='admin-login' ? 'Sign in to admin dashboard' : 'Log in'}</button></>}
      </form>}
      {mode==='login' && <p className="switch" onClick={()=>{setMessage('');setMode('forgot-password')}}>Forgot your password?</p>}
      {mode==='login' && <p className="switch" onClick={()=>setMode('register')}>New here? Open an account</p>}
      {mode==='register' && <p className="switch" onClick={()=>setMode('login')}>Already registered? Log in</p>}
      {mode==='forgot-password' && <p className="switch" onClick={()=>{setMessage('');setMode('login')}}>Back to login</p>}
      {mode==='admin-login' && <p className="hint">Administrator access is restricted to an approved admin profile. Customer accounts cannot enter this dashboard.</p>}




      {message && <p className="message">{message}</p>}
    </section>}

    {session && profile && !isAdmin && window.location.pathname.replace(/\/+$/, '') === '/admin' && <section className="panel"><p className="eyebrow">RESTRICTED ADMINISTRATION</p><h2>Administrator access required</h2><p>This account is not authorised to access the administration area.</p><button onClick={logout}>Sign out</button></section>}

    {mode === 'reset-password' && <section className="panel">
      <p className="eyebrow">ACCOUNT RECOVERY</p><h2>Choose a new password</h2>
      <p>Enter a new password of at least 8 characters for your account.</p>
      <form onSubmit={submitAuth}>
        <label>New password<input type="password" minLength="8" required autoComplete="new-password" value={form.password} onChange={e=>setForm({...form,password:e.target.value})}/></label>
        <button disabled={busy}>{busy?'Updating…':'Save new password'}</button>
      </form>
      {message && <p className="message">{message}</p>}
    </section>}

    {session && mode !== 'reset-password' && busy && !profile && <section className="panel"><p>Loading your secure workspace…</p></section>}

    {session && mode !== 'reset-password' && profile && isAdmin && window.location.pathname.replace(/\/+$/, '') === '/admin' && <section className="dashboard admin-control-centre" id="admin-dashboard">
      <div className="dashboard-head"><div><p className="eyebrow">SECURE ADMINISTRATION</p><h1>Admin dashboard</h1><p>Welcome back · {session.user.email}</p></div><span className="admin-secure-label">● Secure session</span></div>
      <nav className="admin-control-nav" aria-label="Administrator sections">{[['Overview','admin-dashboard'],['Applications','admin-applications'],['Fund customer','admin-funding'],['Customers','admin-customers'],['Accounts','admin-accounts'],['Transactions','admin-transactions'],['Deposits & Withdrawals','admin-requests'],['Notifications','admin-notifications'],['Live Support','admin-support'],['Website Settings','admin-website-settings'],['International Withdrawal','admin-international-withdrawal-settings'],['Email Settings','admin-email-settings'],['Branding & Logo','admin-branding-settings'],['Admin & Security','admin-security-settings']].map(([label,target])=><a key={label} href={'#'+target}>{label}</a>)}</nav>
      <section className="panel wide admin-settings-panel" id="admin-website-settings"><div className="section-heading"><h2>Website Settings</h2><span>Site-wide controls</span></div><form className="request-form" onSubmit={saveSiteSettings}>
        <label>Website name<input required maxLength="80" value={(settingsDraft || siteSettings).site_name} onChange={e=>setSettingsDraft(current=>({...(current || siteSettings),site_name:e.target.value}))}/></label>
        <label>Tagline<input maxLength="120" value={(settingsDraft || siteSettings).tagline} onChange={e=>setSettingsDraft(current=>({...(current || siteSettings),tagline:e.target.value}))}/></label>
        <label>Homepage welcome message<input maxLength="180" value={(settingsDraft || siteSettings).welcome_message} onChange={e=>setSettingsDraft(current=>({...(current || siteSettings),welcome_message:e.target.value}))}/></label>
        <label>Customer support email<input type="email" maxLength="160" value={(settingsDraft || siteSettings).support_email} onChange={e=>setSettingsDraft(current=>({...(current || siteSettings),support_email:e.target.value}))}/></label>
        <label>Customer support phone<input type="tel" maxLength="40" value={(settingsDraft || siteSettings).support_phone} onChange={e=>setSettingsDraft(current=>({...(current || siteSettings),support_phone:e.target.value}))}/></label>
        <button disabled={busy}>{busy?'Saving…':'Save website settings'}</button>
      </form></section>
      <section className="panel wide admin-settings-panel" id="admin-international-withdrawal-settings"><div className="section-heading"><h2>International Withdrawal Settings</h2><span>12 customer-facing stages</span></div><p>Edit the stage titles, explanations and visibility. Saved changes are published to customer withdrawal screens. These stages are informational and do not create a fee or payment requirement by themselves.</p><form className="request-form" onSubmit={saveInternationalWithdrawalSteps}>{withdrawalStepsDraft.map((step,index)=><div key={step.id} style={{border:'1px solid #e4d8c4',borderRadius:12,padding:14,display:'grid',gap:9}}><strong>Stage {String(index+1).padStart(2,'0')}</strong><label>Stage title<input required maxLength="100" value={step.title} onChange={e=>setWithdrawalStepsDraft(current=>current.map((item,i)=>i===index?{...item,title:e.target.value}:item))}/></label><label>Description<textarea required maxLength="300" rows="2" value={step.description} onChange={e=>setWithdrawalStepsDraft(current=>current.map((item,i)=>i===index?{...item,description:e.target.value}:item))}/></label><label style={{display:'flex',alignItems:'center',gap:8}}><input type="checkbox" checked={step.enabled!==false} onChange={e=>setWithdrawalStepsDraft(current=>current.map((item,i)=>i===index?{...item,enabled:e.target.checked}:item))}/> Show this stage to customers</label></div>)}<button disabled={busy}>{busy?'Publishing…':'Save and publish stages'}</button></form><p className="hint">Only approved administrators can edit these site-wide settings. Tax and transfer charges must be genuine, legally applicable and disclosed with their calculation.</p></section>
       <section className="panel wide admin-settings-panel" id="admin-email-settings"><div className="section-heading"><h2>Email Settings</h2><span>Sender identity</span></div><p>Set the preferred sender name and reply-to address for a future email-provider connection. These settings are saved with the site configuration, but they do not send email by themselves. Email delivery must be connected through a server-side provider before notifications can be sent.</p><form className="request-form" onSubmit={saveSiteSettings}><label>Sender display name<input required maxLength="100" value={(settingsDraft || siteSettings).email_sender_name || 'Prime Crest Banking'} onChange={e=>setSettingsDraft(current=>({...((current || siteSettings)),email_sender_name:e.target.value}))}/></label><label>Reply-to email address<input type="email" maxLength="160" placeholder="support@example.com" value={(settingsDraft || siteSettings).email_reply_to || ''} onChange={e=>setSettingsDraft(current=>({...((current || siteSettings)),email_reply_to:e.target.value}))}/></label><button disabled={busy}>{busy?'Saving…':'Save email settings'}</button></form><p className="hint">Provider API keys and SMTP passwords are not stored in this table or exposed to the browser. Password recovery continues to use Supabase Auth.</p></section>
      <section className="panel wide admin-settings-panel" id="admin-branding-settings"><div className="section-heading"><h2>Branding & Logo</h2><span>Brand identity</span></div><form className="request-form" onSubmit={saveSiteSettings}>
        <label>Logo image URL<input type="url" placeholder="https://…" value={(settingsDraft || siteSettings).logo_url} onChange={e=>setSettingsDraft(current=>({...(current || siteSettings),logo_url:e.target.value}))}/></label>
        <label>Primary brand colour<input type="color" value={(settingsDraft || siteSettings).brand_primary} onChange={e=>setSettingsDraft(current=>({...(current || siteSettings),brand_primary:e.target.value}))}/></label>
        <label>Accent / gold colour<input type="color" value={(settingsDraft || siteSettings).brand_accent} onChange={e=>setSettingsDraft(current=>({...(current || siteSettings),brand_accent:e.target.value}))}/></label>
        <div style={{background:(settingsDraft || siteSettings).brand_primary,color:'#fff',borderBottom:'4px solid '+(settingsDraft || siteSettings).brand_accent,padding:'18px',borderRadius:'10px'}}>{(settingsDraft || siteSettings).logo_url ? <img src={(settingsDraft || siteSettings).logo_url} alt="Brand logo preview" style={{maxWidth:'150px',maxHeight:'64px',objectFit:'contain'}}/> : <strong>{(settingsDraft || siteSettings).site_name}</strong>}<small style={{display:'block'}}>{(settingsDraft || siteSettings).tagline}</small></div>
        <button disabled={busy}>{busy?'Saving…':'Save branding'}</button>
      </form><p className="hint">Logo and brand colour settings are shared. Logo URL must point to a publicly accessible image.</p></section>
      <section className="panel wide admin-settings-panel" id="admin-security-settings"><div className="section-heading"><h2>Admin & Security</h2><span>Restricted access</span></div><p>Administrator access is restricted to approved profiles. Role changes are intentionally not available from this browser dashboard.</p><div className="admin-security-grid"><div><small>Signed-in administrator</small><b>{session.user.email}</b></div><div><small>Access role</small><b>Approved administrator</b></div><div><small>Session expiry</small><b>{session.expires_at ? new Date(session.expires_at*1000).toLocaleString() : 'Managed by Supabase Auth'}</b></div></div><div className="actions admin-security-actions"><button type="button" className="secondary" disabled={busy} onClick={refreshAdminSession}>Refresh session</button><button type="button" className="danger" disabled={busy} onClick={signOutAllAdminSessions}>Sign out all devices</button></div><form className="request-form security-password-form" onSubmit={changePassword}><label>Change administrator password<input name="newPassword" type="password" minLength="8" autoComplete="new-password" required placeholder="Enter a new password (8+ characters)"/></label><button disabled={busy}>{busy?'Updating…':'Update administrator password'}</button></form><p className="hint">Financial approvals remain protected by server-side checks. Do not share your password or session. Use a unique password and sign out all devices if you suspect unauthorised access.</p></section>
      <div className="stats"><article><small>PENDING APPLICATIONS</small><strong>{pending.length}</strong></article><article><small>REGISTERED PROFILES LOADED</small><strong>{customers.length}</strong></article><article><small>UNREAD NOTIFICATIONS</small><strong>{adminNotifications.filter(item=>!item.read_at).length}</strong></article></div>
      <section className="panel wide" id="admin-notifications"><div className="section-heading"><h2>Admin notifications</h2><span>{adminNotifications.filter(item=>!item.read_at).length} unread</span></div>
        {adminNotifications.length===0 ? <p>No new notifications. New customer requests and support messages will appear here.</p> : adminNotifications.map(item=><div className="person" key={item.id}><div><b>{item.title}</b><small>{item.body}</small><small>{new Date(item.created_at).toLocaleString()}</small></div>{!item.read_at && <button type="button" className="small secondary" disabled={busy} onClick={async()=>{const {error}=await supabase.from('app_notifications').update({read_at:new Date().toISOString()}).eq('id',item.id);if(error)setMessage(error.message);else setAdminNotifications(rows=>rows.map(row=>row.id===item.id?{...row,read_at:new Date().toISOString()}:row));}}>Mark read</button>}</div>)}
      </section>
      {['loan','investment'].map(kind=><section className="panel wide" id={kind==='loan'?'admin-loans':'admin-investments'} key={kind}><div className="section-heading"><h2>{kind==='loan'?'Loan applications':'Investment applications'}</h2><span>{financialRequests.filter(item=>item.request_type===kind&&item.status==='pending').length} pending</span></div>
        {financialRequests.filter(item=>item.request_type===kind).length===0 ? <p>No {kind} applications have been submitted.</p> : financialRequests.filter(item=>item.request_type===kind).map(item=>{const customer=customers.find(x=>x.user_id===item.user_id);return <div className="person" key={item.id}><div><b>{Number(item.amount).toLocaleString()} {item.currency}</b><small>{customer?.full_name || customer?.email || 'Customer'} · {item.created_at ? new Date(item.created_at).toLocaleString() : 'Date unavailable'}</small><small>{item.purpose || 'No additional details'}</small><small className={`financial-request-status status-${item.status}`}>Application: {item.status}</small>{kind==='loan' && item.status==='approved' && <small className="financial-admin-note">Disbursement: {item.disbursement_status==='disbursed'?'Disbursed':item.disbursement_status==='legacy_review_required'?'Previous approval — verify historical funding':item.disbursement_status==='pending'?'Awaiting separate disbursement':'Not available'}</small>}{item.disbursed_at && <small>Disbursed {new Date(item.disbursed_at).toLocaleString()}</small>}{item.admin_note && <small className="financial-admin-note">Administrator note: {item.admin_note}</small>}</div>{item.status==='pending' && <div className="actions"><button className="small" disabled={busy} onClick={()=>reviewFinancialRequest(item.id,'approved')}>Approve</button><button className="small danger" disabled={busy} onClick={()=>reviewFinancialRequest(item.id,'rejected')}>Reject</button></div>}{kind==='loan' && item.status==='approved' && item.disbursement_status==='pending' && <div className="actions"><button className="small" disabled={busy} onClick={()=>disburseCustomerLoan(item.id)}>Disburse loan</button></div>}</div>;})}
        {kind==='loan' ? <p className="hint">Loan approval records the decision only. Use Disburse loan as a separate step after final checks; disbursement credits the account and records a ledger entry.</p> : <p className="hint">Approving an investment deducts the approved amount from available balance and records a ledger entry. Confirm the agreed terms; investment approval does not guarantee returns.</p>}
      </section>)}
      <section className="panel wide" id="admin-applications"><div className="section-heading"><h2>Pending applications</h2><span>{pending.length} awaiting review</span></div>
        {pending.length===0 ? <p>No pending applications.</p> : pending.map(x=><div className="person" key={x.user_id}>
          <div><b>{x.full_name || 'Name not provided'}</b><small>{x.email} · {x.phone || 'No phone provided'}</small><small>Country: {countries.find(country => country.country_code === x.country_code)?.country_name || x.country_code || 'Not selected'}</small><small>Applied: {x.created_at ? new Date(x.created_at).toLocaleDateString() : 'Date unavailable'}</small></div>
          <div className="actions"><button className="small" disabled={busy} onClick={()=>approve(x.user_id,'approved')}>Approve</button><button className="small danger" disabled={busy} onClick={()=>approve(x.user_id,'rejected')}>Reject</button></div>
        </div>)}
      </section>
      <section className="panel wide" id="admin-funding"><div className="section-heading"><h2>Fund by account number</h2><span>Administrator only</span></div>
        <p>Enter the customer’s account number and amount. After you confirm that the payment has actually been received and checked, the customer’s balance and transaction history update together.</p>
        <form className="request-form" onSubmit={fundByAccountNumber}>
          <label>Customer account number<input inputMode="numeric" maxLength="12" required pattern="[0-9]{12}" placeholder="Enter 12-digit account number" value={directFunding.accountNumber} onChange={e=>setDirectFunding(current=>({...current,accountNumber:e.target.value.replace(/\D/g,'').slice(0,12)}))}/></label>
          <label>Funding amount<input type="number" min="0.01" step="0.01" required placeholder="Amount in customer account currency" value={directFunding.amount} onChange={e=>setDirectFunding(current=>({...current,amount:e.target.value}))}/></label>
          <button disabled={busy}>{busy?'Processing…':'Fund customer account'}</button>
        </form>
      </section>
      <section className="panel wide" id="admin-customers"><div className="section-heading"><h2>Customer profiles</h2><span>{filteredCustomers.length} of {customers.length} profiles</span></div>
        <label className="customer-search-label">Search customers<input className="customer-search" type="search" placeholder="Search name, email, phone, country or account number" value={customerSearch} onChange={e=>setCustomerSearch(e.target.value)}/></label>
        {filteredCustomers.length === 0 ? <p>No customers match that search.</p> : filteredCustomers.map(x=><div className="person customer-admin-row" key={x.user_id}><div><b>{x.full_name || 'Name not provided'}</b><small>{x.email} · {x.phone || 'No phone provided'} · Country: {countries.find(country => country.country_code === x.country_code)?.country_name || x.country_code || 'Not selected'}</small><div className="country-edit"><label>Set customer country<select value={countryEdits[x.user_id] ?? x.country_code ?? ''} onChange={e=>setCountryEdits(current=>({...current,[x.user_id]:e.target.value}))}><option value="">Select country</option>{countries.map(country=><option key={country.country_code} value={country.country_code}>{country.country_name}</option>)}</select></label><button className="small secondary" disabled={busy || !(countryEdits[x.user_id] ?? x.country_code)} onClick={()=>saveCustomerCountry(x.user_id)}>Save country</button></div>{x.account ? <><small>Account: <b>{x.account.account_number}</b> · {x.account.currency} · Balance: {Number(x.account.balance || 0).toFixed(2)} {x.account.currency} · Account status: <b className={x.account.status==='active'?'account-state-active':'account-state-inactive'}>{x.account.status==='active'?'● Active':'○ Inactive'}</b></small><div className="account-control"><span>Customer account access</span><button type="button" className={x.account.status==='active'?'small danger':'small'} disabled={busy} onClick={()=>setCustomerAccountStatus(x.user_id,x.account.status==='active'?'inactive':'active')}>{x.account.status==='active'?'Deactivate account':'Activate account'}</button></div><div className="admin-activity"><b>Recent ledger activity</b>{x.recentTransactions?.length ? x.recentTransactions.map(t=><small key={t.id}>{t.created_at ? new Date(t.created_at).toLocaleString() : 'Date unavailable'} · {t.description || t.entry_type || 'Account entry'} · {t.entry_type==='credit'?'+':'−'}{Number(t.amount).toFixed(2)} {x.account.currency}</small>) : <small>No ledger entries recorded.</small>}</div></> : <small>Account: Not created yet</small>}</div><span className={`status ${x.approval_status}`}>{x.approval_status}</span></div>)}
      </section>
      <section className="panel wide" id="admin-accounts"><div className="section-heading"><h2>Customer accounts</h2><span>{customers.filter(item=>item.account).length} accounts</span></div>
        {customers.filter(item=>item.account).length===0 ? <p>No customer accounts are available.</p> : customers.filter(item=>item.account).map(item=><div className="person" key={item.account.id}><div><b>{item.account.account_number}</b><small>{item.full_name || item.email} · {item.account.currency}</small><small>Available balance: {Number(item.account.balance||0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})} {item.account.currency}</small></div><div className="actions"><span className={`status ${item.account.status==='active'?'approved':'suspended'}`}>{item.account.status}</span><button type="button" className="small secondary" disabled={busy} onClick={()=>setCustomerAccountStatus(item.user_id,item.account.status==='active'?'inactive':'active')}>{item.account.status==='active'?'Deactivate':'Activate'}</button></div></div>)}
      </section>
      <section className="panel wide" id="admin-transactions"><div className="section-heading"><h2>Recent transactions</h2><span>Latest ledger activity</span></div>
        {customers.flatMap(customer=>(customer.recentTransactions||[]).map(entry=>({...entry,customerName:customer.full_name||customer.email,accountCurrency:customer.account?.currency||entry.currency||''}))).sort((a,b)=>new Date(b.created_at||0)-new Date(a.created_at||0)).slice(0,100).length===0 ? <p>No ledger transactions are available yet.</p> : customers.flatMap(customer=>(customer.recentTransactions||[]).map(entry=>({...entry,customerName:customer.full_name||customer.email,accountCurrency:customer.account?.currency||entry.currency||''}))).sort((a,b)=>new Date(b.created_at||0)-new Date(a.created_at||0)).slice(0,100).map(entry=><div className="person" key={entry.id}><div><b>{entry.customerName || 'Customer'} · {entry.description || entry.entry_type || 'Account entry'}</b><small>{entry.created_at ? new Date(entry.created_at).toLocaleString() : 'Date unavailable'}</small></div><strong>{entry.entry_type==='credit'?'+':'−'}{Number(entry.amount||0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})} {entry.accountCurrency}</strong></div>)}
        <p className="hint">This view shows recent ledger entries loaded for customer account summaries. The ledger remains the source of truth for balances and transaction history.</p>
      </section>
      <section className="panel wide" id="admin-requests">
        <div className="section-heading"><h2>Deposit & withdrawal requests</h2><span>{adminRequests.filter(item=>item.status==='pending').length} pending</span></div>
        <p>Review customer deposit and withdrawal requests here. Deposits are credited only after you independently verify receipt. Approved withdrawals are debited from the customer account; the external payout must still be sent separately.</p>
        {adminRequests.length===0 ? <p>No deposit or withdrawal requests have been submitted yet.</p> : adminRequests.map(item=>{
          const customer=customers.find(x=>x.user_id===item.user_id);
          return <div className="person" key={item.id}>
            <div>
              <b>{item.request_type==='withdrawal'?'Withdrawal request':'Deposit request'} · {Number(item.amount).toLocaleString()} {item.currency}</b>
              <small>{customer?.full_name || customer?.email || 'Customer'} · Account {customer?.account?.account_number || 'unavailable'} · {item.created_at ? new Date(item.created_at).toLocaleString() : 'Date unavailable'}</small>
              {item.customer_note && <small>Customer note: {item.customer_note}</small>}
              {item.admin_note && <small>Administrator note: {item.admin_note}</small>}
              <small className={`financial-request-status status-${item.status}`}>Status: {item.status}</small>
              {item.request_type==='withdrawal'&&<div className="withdrawal-stage-admin">
                <small>Beneficiary: {item.beneficiary_name||'—'} · {item.beneficiary_bank||'—'} · {item.beneficiary_account_number||'—'} · {item.beneficiary_country||'—'}</small>
                <small>Method: {item.withdrawal_method||'—'} · SWIFT/BIC: {item.bank_swift_bic||'—'} · IBAN: {item.beneficiary_iban||'—'}</small>
                {Array.from({length:12},(_,idx)=>idx+1).map(number=>{const stage=adminWithdrawalStages.find(z=>z.request_id===item.id&&z.stage_number===number);const current=adminWithdrawalStages.filter(z=>z.request_id===item.id).find(z=>z.status!=='approved');const active=current?.stage_number===number;return <div className="withdrawal-admin-stage" key={number}>
                  <b>Stage {String(number).padStart(2,'0')} · {withdrawalSteps.find(z=>Number(z.id)===number)?.title||'Verification'}</b><small>Status: {stage?.status||'Migration required'}</small>
                  {active&&stage?.status!=='verified'&&stage?.status!=='approved'&&<><label>Issue / replace stage code<input type="text" minLength="6" maxLength="12" value={stageCodeDrafts[item.id+':'+number]||''} onChange={e=>setStageCodeDrafts(v=>({...v,[item.id+':'+number]:e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,12)}))}/></label><button type="button" className="small" disabled={busy||(stageCodeDrafts[item.id+':'+number]||'').length<6} onClick={()=>issueWithdrawalStageCode(item.id,number)}>{stage?.status==='code_issued'?'Replace code':'Issue code'}</button></>}
                  {active&&stage?.status==='verified'&&<><label>Review note (optional)<textarea rows="2" value={stageNotes[item.id+':'+number]||''} onChange={e=>setStageNotes(v=>({...v,[item.id+':'+number]:e.target.value}))}/></label><div className="actions"><button type="button" className="small" disabled={busy} onClick={()=>reviewWithdrawalStage(item.id,number,'approved')}>Approve stage</button><button type="button" className="small danger" disabled={busy} onClick={()=>reviewWithdrawalStage(item.id,number,'rejected')}>Reject stage</button></div></>}
                  {stage?.admin_note&&<small>Review note: {stage.admin_note}</small>}
                </div>;})}
              </div>}
            </div>
            {item.status==='pending' && <div className="actions">
              <button className="small" disabled={busy || (item.request_type==='withdrawal' && item.authorization_status!=='verified')} title={item.request_type==='withdrawal' && item.authorization_status!=='verified'?'All 12 verification stages must be approved first':''} onClick={()=>reviewAccountRequest(item.id,'approved')}>{item.request_type==='withdrawal' && item.authorization_status!=='verified'?'Awaiting 12 stages':'Approve'}</button>
              <button className="small danger" disabled={busy} onClick={()=>reviewAccountRequest(item.id,'rejected')}>Reject</button>
            </div>}
          </div>;
        })}
      </section>
      <section className="panel wide support-chat-admin" id="admin-support">
        <div className="section-heading"><h2>Live customer support</h2><span>{new Set(supportMessages.map(item=>item.user_id)).size} conversations</span></div>
        <p>Messages refresh automatically. Select a customer to read and reply.</p>
        <div className="support-chat-layout"><div className="support-chat-list">
          {Array.from(new Set(supportMessages.map(item=>item.user_id))).map(userId => {
            const customer=customers.find(item=>item.user_id===userId);
            const latest=[...supportMessages].reverse().find(item=>item.user_id===userId);
            return <button type="button" className={selectedChatUser===userId?'support-chat-person active':'support-chat-person'} key={userId} onClick={()=>setSelectedChatUser(userId)}><b>{customer?.full_name || customer?.email || 'Customer'}</b><small>{latest?.message || 'No messages'}</small></button>;
          })}
          {supportMessages.length===0 && <p>No customer messages yet.</p>}
        </div><div className="support-chat-thread">
          {selectedChatUser ? <><div className="support-chat-messages">
            {supportMessages.filter(item=>item.user_id===selectedChatUser).map(item=><div className={item.sender_role==='admin'?'chat-bubble admin':'chat-bubble customer'} key={item.id}><small>{item.sender_role==='admin'?'You · Support':'Customer'} · {new Date(item.created_at).toLocaleString()}</small><p>{item.message}</p></div>)}
          </div><form className="support-chat-compose" onSubmit={sendSupportMessage}><input value={chatDraft} onChange={e=>setChatDraft(e.target.value)} maxLength="4000" placeholder="Write a reply to this customer…" required/><button disabled={busy || !chatDraft.trim()}>Send reply</button></form></> : <p>Select a customer conversation. New customer messages will appear here.</p>}
        </div></div>
      </section>
      {message && <p className="message">{message}</p>}
    </section>}

    {session && mode !== 'reset-password' && profile && !isAdmin && window.location.pathname.replace(/\/+$/, '') !== '/admin' && !authorizationRequestId && <section className="customer-dashboard">
      <header className="customer-dashboard-head approved-customer-header">
        <div className="approved-brand-row">
          <button type="button" className="menu-toggle customer-menu-toggle" aria-label="Open navigation menu" aria-expanded={menuOpen} onClick={()=>setMenuOpen(open=>!open)}><span></span><span></span><span></span></button>
          {siteSettings.logo_url ? <img className="approved-brand-mark approved-brand-logo" src={siteSettings.logo_url} alt=""/> : <div className="approved-brand-mark" aria-hidden="true"><svg viewBox="0 0 40 40"><path d="M20 3 35 9v10c0 9-6 15-15 18C11 34 5 28 5 19V9L20 3Z" fill="none" stroke="currentColor" strokeWidth="2.4"/><path d="M12 17h16M14 17v10m6-10v10m6-10v10M11 28h18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg></div>}
          <div className="approved-brand-name">{siteSettings.site_name}</div>
          <span className="approved-online-status"><i></i> Online</span>
        </div>
        <div className="approved-greeting"><span>Welcome back</span><h1>Good day, <em>{profile.full_name?.split(' ')[0] || 'Customer'}</em></h1></div>
      </header>

      <div className="customer-balance-card approved-balance-card">
        <div className="balance-card-top"><span>▣ &nbsp; TOTAL ACCOUNT BALANCE</span><div className="balance-card-actions"><button type="button" className="balance-visibility" onClick={()=>setShowBalance(value=>!value)} aria-pressed={showBalance} aria-label={showBalance?'Hide account balance':'Show account balance'}><svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>{!showBalance && <path d="M3 3 21 21"/>}</svg></button></div></div>
        <strong>{account ? <><span className="approved-currency-symbol">{account.currency === 'NGN' ? '₦' : account.currency}</span> {showBalance ? Number(account.balance || 0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2}) : '••••••••'}</> : 'Account pending'}</strong>
        <div className="balance-card-bottom">
          <div><small>ACCOUNT NUMBER</small><b>{account?.account_number || 'Not created yet'}</b></div>
          <div><small>CURRENCY</small><b><i className="approved-live-dot"></i> {account?.currency || '—'}</b></div>
          <div><small>STATUS</small><b className={account?.status==='active'?'approved-status-active':'approved-status-pending'}>{account?.status==='active'?'✓ Active':account?.status || profile.approval_status}</b></div>
        </div>
      </div>

      <section className="customer-recent-card approved-recent-card" aria-label="Recent transactions">
        <button type="button" className="approved-recent-toggle" aria-expanded={recentTransactionsOpen} aria-controls="approved-recent-content" onClick={()=>setRecentTransactionsOpen(open=>!open)}>
          <span>Recent transactions</span><span className={recentTransactionsOpen?'approved-recent-arrow is-open':'approved-recent-arrow'}>⌄</span>
        </button>
        {recentTransactionsOpen && <div id="approved-recent-content" className="approved-recent-content">
          <div className="approved-recent-content-heading"><span>Latest account activity</span><button type="button" className="approved-view-all" onClick={()=>document.getElementById('customer-activity')?.scrollIntoView({behavior:'smooth'})}>View all →</button></div>
          {transactions.length ? transactions.slice(0,3).map(t=><div className="customer-list-row" key={t.id}><div><b>{t.description || t.entry_type || t.type || 'Account transaction'}</b><small>{t.created_at ? new Date(t.created_at).toLocaleDateString() : 'Date unavailable'}</small></div><b>{t.entry_type==='credit'?'+':'−'}{Number(t.amount || 0).toLocaleString()} {account?.currency || ''}</b></div>) : <div className="approved-empty-transactions"><span>▤</span><b>No transactions yet</b><small>Your transactions will appear here</small></div>}
        </div>}
      </section>

      <section className="approved-quick-section">
        <div className="approved-section-title"><h2>Quick services</h2><span>›</span></div>
        <div className="customer-shortcuts approved-shortcuts" aria-label="Quick services">
          <button type="button" onClick={()=>openCustomerRequest('deposit')}><span className="shortcut-symbol">＋</span><span>Deposit</span></button>
          <button type="button" onClick={()=>openCustomerRequest('withdrawal')}><span className="shortcut-symbol">↗</span><span>Withdraw</span></button>
          <button type="button" onClick={()=>{setFinancialRequestForm({type:'investment',amount:'',purpose:''});setActiveFeature('investment');}}><span className="shortcut-symbol">▥</span><span>Investment</span></button>
          <button type="button" onClick={()=>{setFinancialRequestForm({type:'loan',amount:'',purpose:''});setActiveFeature('loan');}}><span className="shortcut-symbol">▤</span><span>Loan</span></button>
          <button type="button" onClick={()=>setActiveFeature('statements')}><span className="shortcut-symbol">▤</span><span>Statements</span></button>
          <button type="button" onClick={()=>setActiveFeature('savings')}><span className="shortcut-symbol">◎</span><span>Savings</span></button>
          <button type="button" onClick={openSupportChat}><span className="shortcut-symbol">▱</span><span>Support</span></button>
          <button type="button" onClick={()=>setActiveFeature(activeFeature?'':'more')}><span className="shortcut-symbol">•••</span><span>More</span></button>
        </div>
      </section>

      <section className="customer-promo-banner" aria-label="Prime Crest promotions">
        <div className="customer-promo-copy">
          <span className="customer-promo-eyebrow">PRIME CREST SPOTLIGHT</span>
          <h2>Make your next money move count.</h2>
          <p>Set a savings goal, track your progress and build better financial habits with Prime Crest.</p>
          <button type="button" onClick={()=>setActiveFeature('savings')}>Explore savings goals <span aria-hidden="true">→</span></button>
        </div>
        <div className="customer-promo-art" aria-hidden="true"><span>₦</span><i></i><b></b></div>
        <span className="customer-promo-label">CUSTOMER SPOTLIGHT</span>
      </section>

      {['loan','investment'].includes(activeFeature) && <section className="customer-info-card customer-section feature-panel" id="financial-application-panel"><div className="customer-section-heading"><div><p className="eyebrow">CUSTOMER APPLICATION</p><h2>{activeFeature==='loan'?'Loan application':'Investment application'}</h2></div><button type="button" className="small secondary" onClick={()=>setActiveFeature('')}>Close</button></div><p className="customer-disclaimer">This is an application for review, not an approved loan or investment contract. No money is deducted or credited when you submit it. Rates, terms and outcomes must be confirmed separately in writing.</p><form className="request-form" onSubmit={submitFinancialRequest}><label>Amount ({account?.currency || '—'})<input type="number" min="0.01" step="0.01" required value={financialRequestForm.amount} onChange={e=>setFinancialRequestForm(v=>({...v,amount:e.target.value}))} placeholder="Enter requested amount"/></label><label>Purpose / details<textarea rows="3" maxLength="1000" value={financialRequestForm.purpose} onChange={e=>setFinancialRequestForm(v=>({...v,purpose:e.target.value}))} placeholder={activeFeature==='loan'?'Explain what the loan is for':'Tell us what you would like to invest in'}/></label><button disabled={busy}>{busy?'Submitting…':`Submit ${activeFeature} application`}</button></form></section>}

      {financialRequests.length > 0 && <section className="customer-info-card customer-section account-request-history" id="customer-financial-history">
        <div className="customer-section-heading"><div><p className="eyebrow">APPLICATION TRACKER</p><h2>Loans & investments</h2></div><span className="request-history-count">{financialRequests.length}</span></div>
        <p className="customer-disclaimer">Application approval is separate from loan disbursement. A loan is credited only after the administrator completes the disbursement step.</p>
        {financialRequests.map(item=><article className="account-request-item" key={item.id}>
          <div className="account-request-item-top"><div><b>{item.request_type==='loan'?'Loan application':'Investment application'}</b><small>{new Date(item.created_at).toLocaleString()}</small></div><span className={`account-request-status ${item.status||'pending'}`}>{item.status||'pending'}</span></div>
          <strong className="account-request-amount">{Number(item.amount||0).toLocaleString()} {item.currency||account?.currency||''}</strong>
          {item.request_type==='loan' && item.status==='approved' && <p className="account-request-payout-note">Disbursement: {item.disbursement_status==='disbursed'?'Completed':item.disbursement_status==='legacy_review_required'?'Previous approval — contact support to confirm funding':item.disbursement_status==='pending'?'Approved; awaiting disbursement':'Not available'}</p>}
          {item.disbursed_at && <small className="account-request-reviewed">Disbursed {new Date(item.disbursed_at).toLocaleString()}</small>}
          {item.admin_note && <p><small>Administrator note:</small> {item.admin_note}</p>}
        </article>)}
      </section>}

      {accountRequests.length > 0 && <section className="customer-info-card customer-section account-request-history" id="customer-request-history">
        <div className="customer-section-heading"><div><p className="eyebrow">REQUEST TRACKER</p><h2>Deposit & withdrawal requests</h2></div><span className="request-history-count">{accountRequests.length}</span></div>
        <p className="customer-disclaimer">Track the review of each request below. A deposit is credited only after receipt is verified. An approved withdrawal still requires the administrator to send the payout separately.</p>
        {accountRequests.map(item=><article className="account-request-item" key={item.id}>
          <div className="account-request-item-top"><div><b>{item.request_type==='withdrawal'?'Withdrawal request':'Deposit request'}</b><small>{new Date(item.created_at).toLocaleString()}</small></div><span className={`account-request-status ${item.status||'pending'}`}>{item.status||'pending'}</span></div>
          <strong className="account-request-amount">{Number(item.amount||0).toLocaleString()} {item.currency||account?.currency||''}</strong>
          {item.customer_note && <p><small>Your note:</small> {item.customer_note}</p>}
          {item.admin_note && <p><small>Administrator note:</small> {item.admin_note}</p>}
          {item.request_type==='withdrawal' && item.status==='pending' && item.authorization_status==='required' && <p className="account-request-payout-note">{item.authorization_issued_at ? 'Authorization code issued. Enter the code shared privately by the administrator.' : 'Waiting for the administrator to issue your authorization code.'}</p>}
          {item.request_type==='withdrawal' && item.status==='pending' && item.authorization_status==='verified' && <p className="account-request-payout-note">Authorization verified. Waiting for administrator review.</p>}
          {item.request_type==='withdrawal' && item.status==='pending' && <button type="button" className="small secondary" onClick={()=>{setAuthorizationRequestId(item.id);setWithdrawalCodeInput('');}}>View current verification stage</button>}
          {item.reviewed_at && <small className="account-request-reviewed">Reviewed {new Date(item.reviewed_at).toLocaleString()}</small>}
          {item.request_type==='withdrawal' && item.status==='approved' && <p className="account-request-payout-note">Approved for review. This status does not confirm that the external payout has been sent.</p>}
          {item.request_type==='deposit' && item.status==='pending' && <p className="account-request-payout-note">Waiting for the administrator to verify receipt.</p>}
        </article>)}
      </section>}

      {authorizationRequestId&&<section className="customer-info-card customer-section feature-panel" id="withdrawal-authorization-panel"><div className="customer-section-heading"><div><p className="eyebrow">INTERNATIONAL WITHDRAWAL</p><h2>Withdrawal verification</h2></div><button type="button" className="small secondary" onClick={()=>{setAuthorizationRequestId('');setWithdrawalCodeInput('');}}>Close</button></div>{(()=>{const requestStages=customerWithdrawalStages.filter(x=>x.request_id===authorizationRequestId).sort((a,b)=>a.stage_number-b.stage_number);const stage=requestStages.find(x=>x.status!=='approved');if(!stage)return <p>{requestStages.length===12?'All verification stages are approved. Your withdrawal is awaiting final administrator review.':'Verification details are not available yet. Please refresh shortly or contact support.'}</p>;const config=withdrawalSteps.find(x=>Number(x.id)===Number(stage.stage_number))||{title:'Verification stage '+stage.stage_number,description:'Complete this stage to continue.'};return <div className="withdrawal-current-stage"><span className="eyebrow">CURRENT STAGE {String(stage.stage_number).padStart(2,'0')} OF 12</span><h3>{config.title}</h3><p className="customer-disclaimer">{config.description}</p><p className="financial-request-status">Status: {stage.status==='code_issued'?'Code issued — enter your private code':stage.status==='verified'?'Code verified — waiting for administrator approval':stage.status==='rejected'?'Stage rejected — contact support':'Waiting for administrator to issue the stage code'}</p>{stage.status==='code_issued'&&<form className="request-form" onSubmit={verifyWithdrawalAuthorizationCode}><label>Stage {stage.stage_number} code<input type="text" autoComplete="one-time-code" maxLength="12" minLength="6" required value={withdrawalCodeInput} onChange={e=>setWithdrawalCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,12))} placeholder="Enter code shared privately"/></label><button type="submit" disabled={busy||withdrawalCodeInput.length<6}>{busy?'Verifying…':'Verify stage code'}</button></form>}{stage.status==='verified'&&<p>Your code is verified. The next stage appears only after administrator approval.</p>}{stage.status==='rejected'&&<p>Please contact Prime Crest support for assistance.</p>}</div>;})()}</section>}

      {['deposit','withdrawal'].includes(activeMoneyAction) && <section className="customer-info-card customer-section move-money-panel" id="customer-request-panel">
        <div className="customer-section-heading">
          <div><p className="eyebrow">ACCOUNT SERVICES</p><h2>{activeMoneyAction==='withdrawal'?'Withdrawal':'Deposit'}</h2><p className="customer-disclaimer">Your request will be submitted securely for administrator review. Your account balance will not change until an authorized transaction is completed.</p></div>
          <button type="button" className="small secondary" aria-label="Close request form" title="Close" onClick={()=>setActiveMoneyAction(null)}>Close</button>
        </div>
        <form className="request-form" id="customer-request-form" onSubmit={submitAccountRequest}>
          <label>Amount ({account?.currency || 'USD'})<input type="number" min="0.01" step="0.01" required placeholder={activeMoneyAction==='withdrawal'?'Enter withdrawal amount':'Enter deposit amount'} value={requestForm.amount} onChange={e=>setRequestForm(current=>({...current,amount:e.target.value}))}/></label>
          {activeMoneyAction==='withdrawal'&&<><label>Beneficiary full name<input required maxLength="120" value={requestForm.beneficiary_name} onChange={e=>setRequestForm(v=>({...v,beneficiary_name:e.target.value}))}/></label><label>Destination bank<input required maxLength="120" value={requestForm.beneficiary_bank} onChange={e=>setRequestForm(v=>({...v,beneficiary_bank:e.target.value}))}/></label><label>Beneficiary account number<input required inputMode="numeric" maxLength="34" value={requestForm.beneficiary_account_number} onChange={e=>setRequestForm(v=>({...v,beneficiary_account_number:e.target.value.replace(/\D/g,'').slice(0,34)}))}/></label><label>Destination country<input required maxLength="80" value={requestForm.beneficiary_country} onChange={e=>setRequestForm(v=>({...v,beneficiary_country:e.target.value}))}/></label><label>Withdrawal method<select value={requestForm.withdrawal_method} onChange={e=>setRequestForm(v=>({...v,withdrawal_method:e.target.value}))}><option>International bank transfer</option><option>Domestic bank transfer</option></select></label><label>SWIFT / BIC (if applicable)<input maxLength="20" value={requestForm.bank_swift_bic} onChange={e=>setRequestForm(v=>({...v,bank_swift_bic:e.target.value.toUpperCase()}))}/></label><label>IBAN (if applicable)<input maxLength="34" value={requestForm.beneficiary_iban} onChange={e=>setRequestForm(v=>({...v,beneficiary_iban:e.target.value.toUpperCase().replace(/\s/g,'')}))}/></label></>}
           <label>{activeMoneyAction==='withdrawal'?'Reason for payment':'Note (optional)'}<input type="text" maxLength="500" required={activeMoneyAction==='withdrawal'} placeholder={activeMoneyAction==='withdrawal'?'Explain what this withdrawal is for':'Add a payment reference or note'} value={requestForm.note} onChange={e=>setRequestForm(current=>({...current,note:e.target.value}))}/></label>
          <button type="submit" disabled={busy}>{busy?'Submitting…':activeMoneyAction==='withdrawal'?'Submit withdrawal request':'Submit deposit request'}</button>
        </form>
      </section>}



      <nav className="approved-bottom-nav" aria-label="Customer banking navigation">
        <button type="button" className="active" onClick={()=>document.querySelector('.customer-dashboard')?.scrollIntoView({behavior:'smooth'})}><span>⌂</span>Home</button>
        <button type="button" onClick={()=>document.getElementById('customer-account-details')?.scrollIntoView({behavior:'smooth'})}><span>▱</span>Accounts</button>
        <button type="button" onClick={()=>document.getElementById('customer-activity')?.scrollIntoView({behavior:'smooth'})}><span>◷</span>Activity</button>
        <button type="button" onClick={()=>setActiveFeature('more')}><span>▦</span>Services</button>
        <button type="button" onClick={openSupportChat}><span>●</span>Support</button>
      </nav>

      <button type="button" className="floating-support-button" aria-label="Open live chat support" aria-expanded={chatOpen} onClick={openSupportChat}><span aria-hidden="true">▱</span><small>Live chat</small>{unreadSupportCount>0 && <b className="support-unread-badge">{unreadSupportCount>99?'99+':unreadSupportCount}</b>}</button>

      {activeFeature==='more' && <section className="customer-info-card customer-section feature-panel"><div className="customer-section-heading"><h2>More banking services</h2><button className="small secondary" onClick={()=>setActiveFeature('')}>Close</button></div><div className="feature-shortcuts"><button onClick={()=>setActiveFeature('notifications')}>Notifications</button><button onClick={()=>setActiveFeature('overview')}>Financial overview</button><button onClick={()=>setActiveFeature('savings')}>Savings goals</button><button onClick={()=>setActiveFeature('statements')}>Statements</button><button onClick={()=>setActiveFeature('cards')}>Cards</button><button onClick={()=>setActiveFeature('security')}>Profile & security</button></div></section>}

      {activeFeature==='notifications' && <section className="customer-info-card customer-section feature-panel"><div className="customer-section-heading"><div><p className="eyebrow">ACCOUNT UPDATES</p><h2>Notifications centre</h2></div><button className="small secondary" onClick={()=>setActiveFeature('')}>Close</button></div>{customerNotifications.length ? customerNotifications.map(item=><div className="customer-list-row" key={item.id}><div><b>{item.title}</b><small>{item.body}</small><small>{new Date(item.created_at).toLocaleString()}</small></div>{!item.read_at && <button type="button" className="small secondary" disabled={busy} onClick={async()=>{const readAt=new Date().toISOString();const {error}=await supabase.from('app_notifications').update({read_at:readAt}).eq('id',item.id);if(error)setMessage(error.message);else setCustomerNotifications(rows=>rows.map(row=>row.id===item.id?{...row,read_at:readAt}:row));}}>Mark read</button>}</div>) : <p>No account notifications yet. New account activity and support replies will appear here.</p>}</section>}

      {activeFeature==='overview' && <section className="customer-info-card customer-section feature-panel"><div className="customer-section-heading"><div><p className="eyebrow">YOUR MONEY</p><h2>Financial overview</h2></div><button className="small secondary" onClick={()=>setActiveFeature('')}>Close</button></div><p className="customer-disclaimer">Monthly totals are calculated from recorded ledger entries only. Credits are shown as income and debits as spending.</p><div className="monthly-chart-legend"><span><i className="income-dot"/>Income</span><span><i className="spending-dot"/>Spending</span></div><div className="monthly-chart">{monthlyActivity.map(item=><div className="monthly-chart-column" key={item.label}><div className="monthly-chart-bars"><span className="income-bar" title={`Income ${item.income}`} style={{height:`${Math.max(2,item.income/monthlyMaximum*100)}%`}}/><span className="spending-bar" title={`Spending ${item.spending}`} style={{height:`${Math.max(2,item.spending/monthlyMaximum*100)}%`}}/></div><small>{item.label}</small></div>)}</div><div className="monthly-chart-totals"><div><small>Recorded income</small><b>{monthlyActivity.reduce((sum,item)=>sum+item.income,0).toLocaleString()} {account?.currency||''}</b></div><div><small>Recorded spending</small><b>{monthlyActivity.reduce((sum,item)=>sum+item.spending,0).toLocaleString()} {account?.currency||''}</b></div></div></section>}

      {activeFeature==='savings' && <section className="customer-info-card customer-section feature-panel"><div className="customer-section-heading"><div><p className="eyebrow">PLAN AHEAD</p><h2>Savings goals</h2></div><button className="small secondary" onClick={()=>setActiveFeature('')}>Close</button></div><p className="customer-disclaimer">Set a target and track progress. Creating a goal does not transfer money or change your balance.</p><form className="request-form" onSubmit={createSavingsGoal}><label>Goal name<input required maxLength="80" value={goalForm.title} onChange={e=>setGoalForm(v=>({...v,title:e.target.value}))} placeholder="e.g. Emergency fund"/></label><label>Target amount ({account?.currency||'—'})<input required type="number" min="0.01" step="0.01" value={goalForm.target_amount} onChange={e=>setGoalForm(v=>({...v,target_amount:e.target.value}))} placeholder="Enter target amount"/></label><label>Target date (optional)<input type="date" value={goalForm.target_date} onChange={e=>setGoalForm(v=>({...v,target_date:e.target.value}))}/></label><button disabled={busy}>{busy?'Saving…':'Create savings goal'}</button></form>{savingsGoals.map(goal=><div className="goal-item" key={goal.id}><div className="section-heading"><b>{goal.title}</b><small>{Number(goal.saved_amount||0).toLocaleString()} / {Number(goal.target_amount).toLocaleString()} {account?.currency||''}</small></div><div className="goal-track"><span style={{width:`${Math.min(100,Math.max(0,(Number(goal.saved_amount||0)/Number(goal.target_amount))*100))}%`}}/></div><div className="goal-item-meta"><small>{goal.target_date?`Target date ${new Date(goal.target_date).toLocaleDateString()}`:'No target date set'} · {goal.status}</small><button type="button" className="goal-delete-button" disabled={busy} onClick={()=>deleteSavingsGoal(goal)}>Delete goal</button></div><div className="goal-progress-form"><input aria-label={`Tracked amount for ${goal.title}`} type="number" min="0" max={goal.target_amount} step="0.01" placeholder="Update tracked amount" value={goalProgressDraft[goal.id]??goal.saved_amount??0} onChange={e=>setGoalProgressDraft(v=>({...v,[goal.id]:e.target.value}))}/><button type="button" className="small" disabled={busy} onClick={()=>updateSavingsProgress(goal)}>Update tracker</button></div></div>)}{!savingsGoals.length&&<p>No savings goals yet. Create your first target above.</p>}</section>}

      {activeFeature==='statements' && <section className="customer-info-card customer-section feature-panel"><div className="customer-section-heading"><div><p className="eyebrow">DOCUMENTS</p><h2>Statements & history</h2></div><button className="small secondary" onClick={()=>setActiveFeature('')}>Close</button></div><p>Choose a date range to prepare a printable PDF statement of posted ledger transactions. Pending requests are excluded.</p><div className="request-form statement-date-filters"><label>From date<input type="date" value={statementFrom} onChange={e=>setStatementFrom(e.target.value)}/></label><label>To date<input type="date" value={statementTo} min={statementFrom || undefined} onChange={e=>setStatementTo(e.target.value)}/></label><button type="button" className="secondary" onClick={()=>{setStatementFrom('');setStatementTo('');}}>Clear dates</button></div><div className="statement-summary"><b>{allTransactions.filter(item=>{const date=item.created_at?new Date(item.created_at).toISOString().slice(0,10):'';return (!statementFrom||date>=statementFrom)&&(!statementTo||date<=statementTo);}).length}</b><small>Posted ledger entries in selected period</small></div><button type="button" onClick={downloadStatement} disabled={!allTransactions.length}>Download account statement (PDF)</button></section>}

      {activeFeature==='cards' && <section className="customer-info-card customer-section feature-panel card-management-panel"><div className="customer-section-heading"><div><p className="eyebrow">PAYMENT CARDS</p><h2>Card management</h2></div><button className="small secondary" onClick={()=>setActiveFeature('')}>Close</button></div><div className="card-empty-state"><span>▣</span><strong className="card-service-status">CARD SERVICES COMING SOON</strong><b>No payment card is linked to this account</b><p>Card services are not available yet. When Prime Crest Banking connects a supported card provider, eligible card details and controls will appear here.</p><button type="button" className="card-support-button" onClick={()=>{setChatOpen(true);setMessage('You can send a message to our support team here.');}}>Contact Support</button></div></section>}

      {activeFeature==='security' && <section className="customer-info-card customer-section feature-panel"><div className="customer-section-heading"><div><p className="eyebrow">ACCOUNT PROTECTION</p><h2>Profile & security</h2></div><button className="small secondary" onClick={()=>setActiveFeature('')}>Close</button></div><div className="customer-account-details"><div><small>Full name</small><b>{profile.full_name||'Not provided'}</b></div><div><small>Email</small><b>{session.user.email}</b></div><div><small>Phone</small><b>{profile.phone||'Not provided'}</b></div><div><small>Account verification</small><b>{profile.approval_status}</b></div></div><form className="request-form security-password-form" onSubmit={changePassword}><label>New password<input name="newPassword" type="password" minLength="8" autoComplete="new-password" required placeholder="At least 8 characters"/></label><button disabled={busy}>{busy?'Updating…':'Update password'}</button></form><button className="secondary" type="button" onClick={logout}>Sign out of this device</button></section>}

      <div className="customer-overview-grid">
        <article className="customer-info-card">
          <div className="customer-card-heading"><span className="customer-card-icon">▥</span><div><b>Investment portfolio</b><small>Your recorded investment holdings</small></div></div>
          <strong className="customer-metric">Awaiting your first investment</strong>
          <p>Choose an investment amount and submit a funding request. Your portfolio will show confirmed investment records entered by the administrator. No estimated or simulated returns are displayed.</p>
        </article>
        <article className="customer-info-card">
          <div className="customer-card-heading"><span className="customer-card-icon">◷</span><div><b>Account activity</b><small>Recent recorded transactions</small></div></div>
          <strong className="customer-metric">{transactions.length}</strong>
          <p>Recorded transaction{transactions.length === 1 ? '' : 's'} on this account.</p>
        </article>
      </div>

      {profile.approval_status==='pending' && <div className="notice">Your application is awaiting administrator review. Your account features will become available after approval.</div>}
      {profile.approval_status==='rejected' && <div className="notice">Your application was not approved. Please contact the platform administrator.</div>}

      {profile.approval_status==='approved' && profile.role!=='admin' && <>
        <section className="customer-info-card customer-section" id="customer-account-details">
          <div className="customer-section-heading"><div><p className="eyebrow">ACCOUNT</p><h2>Accounts overview</h2></div><span className={`status ${account?.status || 'pending'}`}>{account?.status || 'Not created'}</span></div>
          {account ? <div className="customer-account-details">
            <div><small>Account number</small><b>{account.account_number}</b></div>
            <div><small>Account currency</small><b>{account.currency}</b></div>
             <div><small>Available balance</small><b>{showBalance ? Number(account.balance || 0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2}) : '••••••••'}</b></div>
            <div><small>Account status</small><b className={account.status==='active'?'account-state-active':'account-state-inactive'}>{account.status==='active'?'● Active':'○ Inactive'}</b></div>
          </div> : <p>Your account will appear here after activation.</p>}
        </section>

        <section className="customer-info-card customer-section" id="customer-activity">
          <div className="customer-section-heading customer-activity-heading"><div><p className="eyebrow">TRANSACTIONS</p><h2>Recent activity</h2></div></div>
          {transactions.length ? transactions.map(t=><div className="customer-list-row" key={t.id}><div><b>{t.description || t.entry_type || t.type || 'Account transaction'}</b><small>{t.created_at ? new Date(t.created_at).toLocaleString() : 'Date unavailable'}</small></div><b>{t.amount} {account?.currency}</b></div>) : <p>No completed transactions recorded yet.</p>}
        </section>
      </>}

      {chatOpen && <section className="customer-support-popup" id="customer-support" role="dialog" aria-label="Live chat with Prime Crest support">
        <div className="customer-support-popup-head"><div><span className="eyebrow">HELP & SUPPORT</span><h2>Live chat</h2><small>Prime Crest support team</small></div><div className="customer-support-popup-actions"><button type="button" aria-label="Refresh messages" onClick={loadSupportMessages}>↻</button><button type="button" className="customer-support-back" aria-label="Back to dashboard" onClick={()=>setChatOpen(false)}><span aria-hidden="true">←</span> Back</button></div></div>
        <div className="support-chat-messages customer-chat-messages">
          {supportMessages.map(item=><div className={item.sender_role==='admin'?'chat-bubble admin':'chat-bubble customer'} key={item.id}><small>{item.sender_role==='admin'?'Prime Crest Support':'You'} · {new Date(item.created_at).toLocaleString()}</small><p>{item.message}</p></div>)}
          {supportMessages.length===0 && <p className="customer-chat-empty">No messages yet. Send us a message if you need assistance.</p>}
        </div><form className="support-chat-compose" onSubmit={sendSupportMessage}><input value={chatDraft} onChange={e=>setChatDraft(e.target.value)} maxLength="4000" placeholder="Type your message…" required/><button disabled={busy || !chatDraft.trim()}>Send</button></form>
      </section>}
      {message && <p className="message">{message}</p>}
    </section>}

    {session && mode !== 'reset-password' && profile && !isAdmin && authorizationRequestId && <section className="customer-dashboard withdrawal-verification-page">
      <header className="customer-dashboard-head approved-customer-header">
        <div className="approved-brand-row"><div className="approved-brand-mark" aria-hidden="true"><svg viewBox="0 0 40 40"><path d="M20 3 35 9v10c0 9-6 15-15 18C11 34 5 28 5 19V9L20 3Z" fill="none" stroke="currentColor" strokeWidth="2.4"/><path d="M12 17h16M14 17v10m6-10v10m6-10v10M11 28h18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg></div><div className="approved-brand-name">{siteSettings.site_name}</div></div>
        <div className="approved-greeting"><span>WITHDRAWAL APPLICATION</span><h1>Authorization code</h1><p>Enter the private authorization code issued for your withdrawal request.</p></div>
      </header>
      <section className="customer-info-card customer-section withdrawal-verification-shell">
        <div className="customer-section-heading"><div><p className="eyebrow">WITHDRAWAL REQUEST</p><h2>Authorization code</h2><p className="customer-disclaimer">Your withdrawal request has been submitted. Enter the authorization code issued privately by the administrator.</p></div></div>
        {(()=>{const req=accountRequests.find(x=>x.id===authorizationRequestId);const requestStages=customerWithdrawalStages.filter(x=>x.request_id===authorizationRequestId).sort((a,b)=>a.stage_number-b.stage_number);const stage=requestStages.find(x=>x.status!=='approved');const config=stage?(withdrawalSteps.find(x=>Number(x.id)===Number(stage.stage_number))||{title:'Verification stage '+stage.stage_number,description:'Complete this stage to continue.'}):null;return <div className="withdrawal-current-stage">
          <div className="withdrawal-request-summary"><span>Withdrawal request</span><b>{req?Number(req.amount).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})+' '+(req.currency||account?.currency||''): 'Submitted'}</b><small>Reason for payment: {req?.customer_note?.trim() || 'Withdrawal request'}</small><small>Beneficiary: {req?.beneficiary_name || 'As provided in your withdrawal application'}</small></div>
          {stage?<><span className="eyebrow">AUTHORIZATION CODE</span><h3>Authorization code</h3><p className="financial-request-status">{stage.status==='code_issued'?'Your authorization code is ready. Enter the code privately provided by Prime Crest support.':stage.status==='verified'?'Code verified. Your application is waiting for administrator approval before the next code is released.':stage.status==='rejected'?'This stage needs administrator assistance. Please contact support.':'Your code request is pending. Please wait while the administrator issues the authorization code.'}</p>
          {stage.status==='code_issued'&&<form className="request-form withdrawal-code-entry" onSubmit={verifyWithdrawalAuthorizationCode}><label>Authorization code<input type="text" autoComplete="one-time-code" maxLength="12" minLength="6" required value={withdrawalCodeInput} onChange={e=>setWithdrawalCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,12))} placeholder="Enter the code provided to you"/></label><button type="submit" disabled={busy||withdrawalCodeInput.length<6}>{busy?'Verifying…':'Submit authorization code'}</button></form>}
          {stage.status==='verified'&&<p>Your code has been verified. The next stage will appear here after administrator approval.</p>}
          {stage.status==='rejected'&&<p>Please contact support before proceeding.</p>}</>:<><span className="eyebrow">AUTHORIZATION CODE</span><h3>Authorization code</h3><p>Your withdrawal application has been submitted. The administrator will issue your authorization code here.</p></>}
        </div>})()}
        <div className="withdrawal-verification-actions"><button type="button" className="secondary" disabled={busy} onClick={async()=>{setBusy(true);try{const result=await supabase.from('withdrawal_verification_stages').select('id,request_id,user_id,stage_number,status,attempts,issued_by,issued_at,verified_at,reviewed_by,reviewed_at,admin_note,created_at').eq('request_id',authorizationRequestId).order('stage_number');if(result.error)throw result.error;setCustomerWithdrawalStages(result.data||[]);setMessage('Verification status refreshed.');}catch(error){setMessage(error.message||'Could not refresh verification status.');}finally{setBusy(false);}}}>Refresh verification status</button><button type="button" className="secondary" onClick={()=>{setAuthorizationRequestId('');setWithdrawalCodeInput('');setMessage('');}}>Back to dashboard</button></div>
      </section>
      {message && <p className="message">{message}</p>}
    </section>}

    {session && mode !== 'reset-password' && !profile && !busy && <section className="panel"><p>We couldn't load your profile. {message}</p><button onClick={logout}>Sign out</button></section>}
    <footer>© Prime Crest Banking · Secure digital account access.</footer>
  </main>;
}
createRoot(document.getElementById('root')).render(<App/>);
