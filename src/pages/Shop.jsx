import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useLang } from '../lib/i18n'
import { addToCart, cartCount } from '../lib/cart'

const SORT_OPTIONS = [
  { value: 'featured', en: 'Featured', ur: 'Featured' },
  { value: 'price-asc', en: 'Price: low to high', ur: 'Price: kam se zyada' },
  { value: 'price-desc', en: 'Price: high to low', ur: 'Price: zyada se kam' },
  { value: 'name', en: 'Name A–Z', ur: 'Naam A–Z' },
]

// Product image (Step 38c, U-7): renders p.image_url when present, with an
// onError fallback to the teal capsule tile (same feather-style capsule SVG
// as Home 38a). The tile fills the same area as the image so every card
// stays the same height whether or not the product has a photo. No emoji.
function ProductImage({ p }) {
  const [broken, setBroken] = useState(false)
  if (p.image_url && !broken) {
    return <img src={p.image_url} alt={p.name || ''} loading="lazy" onError={() => setBroken(true)} className="h-36 w-full rounded-xl object-cover" />
  }
  return (
    <span className="flex h-36 w-full items-center justify-center rounded-xl bg-teal-50 text-teal-700">
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="2" y="9" width="20" height="8" rx="4" transform="rotate(-45 12 12)"></rect><line x1="8.5" y1="8.5" x2="15.5" y2="15.5"></line></svg>
    </span>
  )
}

export default function Shop() {
  const { lang, t } = useLang()
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [count, setCount] = useState(0)
  const [msg, setMsg] = useState('')
  const [cat, setCat] = useState('All')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState('featured')
  const [menu, setMenu] = useState(null)

  useEffect(() => {
    supabase.from('products').select('*').eq('is_active', true)
      .then(({ data }) => { setProducts(data || []); setLoading(false) })
    setCount(cartCount())
  }, [])

  useEffect(() => {
    if (!menu) return
    function onKey(e) { if (e.key === 'Escape') setMenu(null) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menu])

  // Toast auto-dismiss (Step 38c, N-3): the "added to cart" toast goes away
  // after ~3 seconds.
  useEffect(() => {
    if (!msg) return
    const id = setTimeout(() => setMsg(''), 3000)
    return () => clearTimeout(id)
  }, [msg])

  function add(p) {
    addToCart(p, 1)
    setCount(cartCount())
    setMsg((p.name || '') + ' — ' + (lang === 'en' ? 'added to cart.' : 'cart mein add ho gaya.'))
  }

  const categories = ['All', ...new Set(products.map(p => p.category || 'General'))]
  const filtered = (cat === 'All' ? products : products.filter(p => (p.category || 'General') === cat))
    .filter(p => (p.name || '').toLowerCase().includes(q.trim().toLowerCase()))
  const shown = [...filtered].sort((a, b) => {
    if (sort === 'price-asc') return (a.price || 0) - (b.price || 0)
    if (sort === 'price-desc') return (b.price || 0) - (a.price || 0)
    if (sort === 'name') return (a.name || '').localeCompare(b.name || '')
    return 0
  })

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <h1 className="min-w-0 text-2xl font-bold text-slate-900 sm:text-3xl">{t('shop.title')}</h1>
        <Link to="/cart" className="btn-primary shrink-0 !px-4 !py-2">
          {t('shop.cart')} ({count}) →
        </Link>
      </div>
      <p className="mt-1 text-sm text-slate-500">{t('shop.sub')}</p>

      {/* Added-to-cart toast (Step 38c, N-3): fixed near the top, with a
          View Cart link and a close button; auto-dismisses after 3s. */}
      {msg && (
        <div className="fixed left-1/2 top-20 z-50 -translate-x-1/2 px-4">
          <div className="card flex items-center gap-3 !py-3 shadow-lg">
            <span className="text-sm font-semibold text-slate-900">{msg}</span>
            <Link to="/cart" className="shrink-0 whitespace-nowrap text-sm font-bold text-teal-700 hover:underline">{lang === 'en' ? 'View Cart →' : 'Cart Dekho →'}</Link>
            <button type="button" onClick={() => setMsg('')} aria-label="Close" className="shrink-0 rounded-lg px-2 py-1 text-sm text-slate-500 hover:bg-slate-100">✕</button>
          </div>
        </div>
      )}

      <div className="relative mt-4 flex gap-2">
        <input className="input min-w-0 flex-[1_1_70%] !w-auto" placeholder={lang === 'en' ? 'Search products…' : 'Product dhoondo…'} value={q} onChange={e => setQ(e.target.value)} />
        <div className="relative min-w-0 flex-[1_1_15%]">
          <button type="button" aria-label={lang === 'en' ? 'Sort products' : 'Sort karein'} onClick={() => setMenu(menu === 'sort' ? null : 'sort')}
            className={`btn-outline relative flex min-h-11 w-full items-center justify-center !px-0 !py-2.5${sort !== 'featured' ? ' !border-teal-600 !bg-teal-50 !text-teal-700' : ''}`}>
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 7.5L7.5 3m0 0L12 7.5M7.5 3v13.5m0 0L3 12m4.5 4.5L12 21" />
            </svg>
            {sort !== 'featured' && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-teal-600" />}
          </button>
          {menu === 'sort' && (
            <div className="absolute right-0 z-50 mt-2 w-56 rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
              {SORT_OPTIONS.map(o => (
                <button key={o.value} type="button" onClick={() => { setSort(o.value); setMenu(null) }}
                  className={`flex w-full items-center justify-between px-4 py-2.5 text-left text-sm ${sort === o.value ? 'font-semibold text-teal-700' : 'text-slate-700 hover:bg-slate-50'}`}>
                  <span>{lang === 'en' ? o.en : o.ur}</span>
                  {sort === o.value && <span className="h-2 w-2 shrink-0 rounded-full bg-teal-600" />}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="relative min-w-0 flex-[1_1_15%]">
          <button type="button" aria-label={lang === 'en' ? 'Filter by category' : 'Category filter'} onClick={() => setMenu(menu === 'filter' ? null : 'filter')}
            className={`btn-outline relative flex min-h-11 w-full items-center justify-center !px-0 !py-2.5${cat !== 'All' ? ' !border-teal-600 !bg-teal-50 !text-teal-700' : ''}`}>
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3c2.755 0 5.455.232 8.083.678.533.09.917.556.917 1.096v1.044a2.25 2.25 0 01-.659 1.591l-5.432 5.432a2.25 2.25 0 00-.659 1.591v2.927a2.25 2.25 0 01-1.244 2.013L9.75 21v-6.568a2.25 2.25 0 00-.659-1.591L3.659 7.409A2.25 2.25 0 013 5.818V4.774c0-.54.384-1.006.917-1.096A48.32 48.32 0 0112 3z" />
            </svg>
            {cat !== 'All' && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-teal-600" />}
          </button>
          {menu === 'filter' && (
            <div className="absolute right-0 z-50 mt-2 w-56 rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
              {categories.map(c => (
                <button key={c} type="button" onClick={() => { setCat(c); setMenu(null) }}
                  className={`flex w-full items-center justify-between px-4 py-2.5 text-left text-sm ${cat === c ? 'font-semibold text-teal-700' : 'text-slate-700 hover:bg-slate-50'}`}>
                  <span>{c}</span>
                  {cat === c && <span className="h-2 w-2 shrink-0 rounded-full bg-teal-600" />}
                </button>
              ))}
            </div>
          )}
        </div>
        {menu && <div className="fixed inset-0 z-40" onClick={() => setMenu(null)} />}
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {loading && (
          <p className="card text-sm text-slate-500 sm:col-span-2 lg:col-span-3">{t('common.loading')}</p>
        )}
        {!loading && shown.length === 0 && (
          <p className="card text-sm text-slate-500 sm:col-span-2 lg:col-span-3">{t('shop.noProducts')}</p>
        )}
        {!loading && shown.map(p => (
          <div key={p.id} className="card flex flex-col">
            <ProductImage p={p} />
            {p.slug ? (
              <Link to={`/shop/${p.slug}`} className="mt-3 font-bold text-slate-900 hover:text-teal-700 hover:underline">{p.name}</Link>
            ) : (
              <h3 className="mt-3 font-bold text-slate-900">{p.name}</h3>
            )}
            <p className="mt-1 flex-1 text-sm text-slate-500">{p.description || p.category || 'Pharmacy product'}</p>
            <p className="mt-3 text-lg font-bold text-teal-700">Rs. {p.price}</p>
            <p className="text-xs text-slate-400">{t('shop.stock')} {p.stock}</p>
            <div className="mt-4 flex gap-2">
              <button onClick={() => add(p)} className="btn-primary flex-1 !py-2" disabled={p.stock <= 0}>
                {p.stock <= 0 ? t('shop.outStock') : t('shop.addCart')}
              </button>
              {p.slug && (
                <Link to={`/shop/${p.slug}`} className="btn-outline !py-2">{lang === 'en' ? 'Details' : 'Details'}</Link>
              )}
            </div>
          </div>
        ))}
      </div>

      <p className="mt-6 text-sm text-slate-500">{t('shop.manualPay')} — {t('shop.payNote')}</p>
    </div>
  )
}
