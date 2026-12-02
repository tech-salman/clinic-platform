import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/AuthContext'
import { useLang } from '../lib/i18n'

// Step 38e (N-7): show/hide password eye icons (no new dependency).
const eyeSvg = (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>)
const eyeOffSvg = (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" /><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" /><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" /><line x1="1" y1="1" x2="23" y2="23" /></svg>)

export default function Login() {
  const { user, signOut } = useAuth()
  const { lang, t } = useLang()
  const navigate = useNavigate()
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [showNewPass, setShowNewPass] = useState(false)
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [msg, setMsg] = useState('')
  const [isErr, setIsErr] = useState(false)
  const [forgotOpen, setForgotOpen] = useState(false)
  const [isRecovery, setIsRecovery] = useState(false)
  const [newPass, setNewPass] = useState('')

  // When the user opens the reset link from their email, Supabase
  // fires PASSWORD_RECOVERY - show the new-password form.
  // If the link was expired or already used, Supabase lands back
  // with #error=access_denied&error_code=otp_expired instead -
  // show that plainly so the user knows to request a fresh link.
  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1))
    if (hash.get('error')) {
      setMsg(lang === 'en' ? 'This reset link is invalid or has expired. Please request a new one below.' : 'Ye reset link expire ho gaya hai ya pehle use ho chuka hai. Neeche se naya link mangwao.')
      setIsErr(true)
      setForgotOpen(true)
      window.history.replaceState(null, '', window.location.pathname)
    }
    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setIsRecovery(true)
    })
    return () => listener.subscription.unsubscribe()
  }, [])

  if (user && isRecovery) {
    return (
      <div className="mx-auto max-w-md">
        <div className="card">
          <h1 className="text-2xl font-bold text-slate-900">{lang === 'en' ? 'Set a new password' : 'Naya password lagao'}</h1>
          <p className="mt-1 text-sm text-slate-500">{lang === 'en' ? 'Enter a new password for your account.' : 'Apne account ke liye naya password likho.'}</p>
          <form onSubmit={handleUpdatePassword} className="mt-6 space-y-4">
            <div><label className="label">{lang === 'en' ? 'New password' : 'Naya password'}</label>
              <div className="relative">
                <input type={showNewPass ? 'text' : 'password'} className="input !pr-11" placeholder="••••••••" value={newPass} onChange={e => setNewPass(e.target.value)} required />
                <button type="button" onClick={() => setShowNewPass(!showNewPass)} aria-label={showNewPass ? 'Hide password' : 'Show password'} className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-600">
                  {showNewPass ? eyeOffSvg : eyeSvg}
                </button>
              </div></div>
            <button type="submit" className="btn-primary w-full !py-3">{lang === 'en' ? 'Update password' : 'Password badlo'}</button>
          </form>
          {msg && <p className={`mt-4 ${isErr ? 'msg-err' : 'msg-ok'}`}>{msg}</p>}
        </div>
      </div>
    )
  }

  if (user) {
    return (
      <div className="mx-auto max-w-md">
        <div className="card text-center">
          <span className="text-4xl">✅</span>
          <h1 className="mt-3 text-xl font-bold text-slate-900">{t('login.loggedIn')}</h1>
          <p className="mt-1 text-sm text-slate-500">{user.email}</p>
          {/* Step 38e (U-2): the old card dead-ended here — go to My Account instead. */}
          <button onClick={() => navigate('/account')} className="btn-primary mt-5 w-full">{lang === 'en' ? 'Go to My Account' : 'My Account par jao'}</button>
          <button onClick={signOut} className="btn-outline mt-2 w-full">{t('nav.logout')}</button>
        </div>
      </div>
    )
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setMsg(''); setIsErr(false)
    if (mode === 'signup') {
      const { data, error } = await supabase.auth.signUp({ email, password })
      if (error) { setMsg(error.message); setIsErr(true); return }
      const newUser = data.user
      if (newUser) {
        const { error: pErr } = await supabase.from('profiles').insert({
          id: newUser.id, full_name: fullName, phone, email, role: 'patient'
        })
        if (pErr) { setMsg(t('login.profileErr') + ' ' + pErr.message); setIsErr(true); return }
      }
      setMsg(t('login.created'))
      setMode('login')
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) { setMsg(error.message); setIsErr(true) }
      else navigate('/account') // Step 38e (U-2): no dead-end — land on My Account.
    }
  }

  async function handleForgot(e) {
    e.preventDefault()
    setMsg(''); setIsErr(false)
    if (!email) { setMsg(lang === 'en' ? 'Enter your email first.' : 'Pehle apni email likho.'); setIsErr(true); return }
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + '/login' })
    if (error) { setMsg(error.message); setIsErr(true) }
    else {
      setMsg(lang === 'en' ? 'Reset link sent. Check your inbox (and spam).' : 'Reset link bhej diya gaya hai, apna inbox (aur spam) check karo.')
      setForgotOpen(false)
    }
  }

  async function handleUpdatePassword(e) {
    e.preventDefault()
    setMsg(''); setIsErr(false)
    if (!newPass || newPass.length < 6) { setMsg(lang === 'en' ? 'Password must be at least 6 characters.' : 'Password kam se kam 6 harf ka hona chahiye.'); setIsErr(true); return }
    const { error } = await supabase.auth.updateUser({ password: newPass })
    if (error) { setMsg(error.message); setIsErr(true) }
    else {
      setMsg(lang === 'en' ? 'Password updated. You can now log in.' : 'Password badal gaya hai. Ab login kar sakte ho.')
      setIsRecovery(false); setNewPass('')
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <div className="card">
        <h1 className="text-2xl font-bold text-slate-900">{mode === 'login' ? t('login.welcome') : t('login.create')}</h1>
        <p className="mt-1 text-sm text-slate-500">
          {mode === 'login' ? t('login.sub') : t('login.subSignup')}
        </p>
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {mode === 'signup' && (
            <>
              <div><label className="label">{t('login.name')}</label>
                <input className="input" placeholder="Muhammad Salman" value={fullName} onChange={e => setFullName(e.target.value)} required /></div>
              <div><label className="label">{t('login.phone')}</label>
                <input className="input" placeholder="03XX-XXXXXXX" value={phone} onChange={e => setPhone(e.target.value)} /></div>
            </>
          )}
          <div><label className="label">{t('login.email')}</label>
            <input type="email" className="input" placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)} required /></div>
          <div><label className="label">{t('login.password')}</label>
            <div className="relative">
              <input type={showPass ? 'text' : 'password'} className="input !pr-11" placeholder="••••••••" value={password} onChange={e => setPassword(e.target.value)} required />
              <button type="button" onClick={() => setShowPass(!showPass)} aria-label={showPass ? 'Hide password' : 'Show password'} className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-600">
                {showPass ? eyeOffSvg : eyeSvg}
              </button>
            </div></div>
          <button type="submit" className="btn-primary w-full !py-3">{mode === 'login' ? t('login.btn') : t('login.signupBtn')}</button>
        </form>
        {mode === 'login' && (
          <div className="mt-4 text-center">
            <button onClick={() => { setForgotOpen(!forgotOpen); setMsg(''); setIsErr(false) }} className="text-sm font-semibold text-teal-700 hover:underline">
              {lang === 'en' ? 'Forgot password?' : 'Password bhool gaye?'}
            </button>
            {forgotOpen && (
              <form onSubmit={handleForgot} className="mt-4 space-y-3 rounded-xl bg-slate-50 p-4 text-left">
                <p className="text-sm text-slate-500">{lang === 'en' ? 'Enter your account email and we will send a reset link.' : 'Apni account wali email likho, reset link bhej denge.'}</p>
                <input type="email" className="input" placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)} required />
                <button type="submit" className="btn-outline w-full !py-2">{lang === 'en' ? 'Send reset link' : 'Reset link bhejo'}</button>
              </form>
            )}
          </div>
        )}
        <button onClick={() => setMode(mode === 'login' ? 'signup' : 'login')} className="mt-4 w-full text-center text-sm font-semibold text-teal-700 hover:underline">
          {mode === 'login' ? t('login.switchSignup') : t('login.switchLogin')}
        </button>
        {msg && <p className={`mt-4 ${isErr ? 'msg-err' : 'msg-ok'}`}>{msg}</p>}
      </div>
    </div>
  )
}
