import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useLang } from '../lib/i18n'
import { addToCart } from '../lib/cart'

// Product image (Step 38c, U-7): renders product.image_url when present,
// with an onError fallback to the teal capsule tile (same feather-style
// capsule SVG as Home 38a). The tile fills the same area as the image so
// the layout never jumps. No emoji.
function ProductImage({ product }) {
  const [broken, setBroken] = useState(false)
  if (product.image_url && !broken) {
    return <img src={product.image_url} alt={product.name || ''} onError={() => setBroken(true)} className="h-48 w-full rounded-xl object-cover" />
  }
  return (
    <span className="flex h-48 w-full items-center justify-center rounded-xl bg-teal-50 text-teal-700">
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="2" y="9" width="20" height="8" rx="4" transform="rotate(-45 12 12)"></rect><line x1="8.5" y1="8.5" x2="15.5" y2="15.5"></line></svg>
    </span>
  )
}

export default function ProductDetail() {
  const { slug } = useParams()
  const { lang, t } = useLang()
  const [product, setProduct] = useState(null)
  const [loading, setLoading] = useState(true)
  const [qty, setQty] = useState(1)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    supabase.from('products').select('*').eq('slug', slug).single()
      .then(({ data }) => { setProduct(data || null); setLoading(false) })
  }, [slug])

  if (loading) return <p className="card text-sm text-slate-500">Loading...</p>
  if (!product) {
    return (
      <div className="mx-auto max-w-2xl">
        <div className="card text-center">
          <h1 className="text-xl font-bold text-slate-900">{lang === 'en' ? 'Product not found' : 'Product nahi mila'}</h1>
          <Link to="/shop" className="btn-outline mt-5">← {t('nav.shop')}</Link>
        </div>
      </div>
    )
  }

  function add() {
    addToCart(product, qty)
    setMsg(lang === 'en' ? 'Added to cart.' : 'Cart mein add ho gaya.')
  }

  return (
    <div className="mx-auto max-w-2xl">
      <Link to="/shop" className="text-sm font-semibold text-teal-700 hover:underline">← {t('nav.shop')}</Link>
      <div className="card mt-4">
        <ProductImage product={product} />
        <h1 className="mt-4 text-2xl font-bold text-slate-900">{product.name}</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">{product.description || product.category || 'Pharmacy product'}</p>
        <p className="mt-4 text-2xl font-bold text-teal-700">Rs. {product.price}</p>
        <p className="mt-1 text-sm text-slate-500">{t('shop.stock')} {product.stock}</p>
        {product.stock > 0 ? <span className="badge-green mt-3">{t('book.available')}</span> : <span className="badge-slate mt-3">{t('shop.outStock')}</span>}
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <label className="label !mb-0">{lang === 'en' ? 'Quantity' : 'Miqdaar'}</label>
          <div className="flex items-center gap-2">
            <button type="button" className="btn-outline !min-h-11 !min-w-11 !px-3 !py-2.5" onClick={() => setQty(q => Math.max(1, q - 1))}>−</button>
            <span className="w-8 text-center font-bold text-slate-900">{qty}</span>
            <button type="button" className="btn-outline !min-h-11 !min-w-11 !px-3 !py-2.5" onClick={() => setQty(q => Math.min(Number(product.stock || 99), q + 1))}>+</button>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <button onClick={add} className="btn-primary" disabled={product.stock <= 0}>{t('shop.addCart')}</button>
          <Link to="/cart" className="btn-outline">{lang === 'en' ? 'View Cart →' : 'Cart Dekho →'}</Link>
        </div>
        {msg && <p className="msg-ok mt-4">{msg}</p>}
      </div>
    </div>
  )
}
