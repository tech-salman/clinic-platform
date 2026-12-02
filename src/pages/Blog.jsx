import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useLang } from '../lib/i18n'

// Fallback excerpt (Step 38j, N-11): when a post has no excerpt, derive one
// from the first ~120 characters of its content — cut at a word boundary,
// never crash on empty content, never show raw HTML.
function excerptFor(p) {
  if (p.excerpt && String(p.excerpt).trim()) return p.excerpt
  const text = String(p.content || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
  if (!text) return ''
  if (text.length <= 120) return text
  const cut = text.slice(0, 120)
  const lastSpace = cut.lastIndexOf(' ')
  return (lastSpace > 40 ? cut.slice(0, lastSpace) : cut) + '…'
}

export default function Blog() {
  const { lang, t } = useLang()
  const [posts, setPosts] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase.from('blog_posts').select('*').eq('is_published', true)
      .order('created_at', { ascending: false })
      .then(({ data }) => { setPosts(data || []); setLoading(false) })
  }, [])

  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">{lang === 'en' ? 'Blog' : 'Blog'}</h1>
      <p className="mt-1 text-sm text-slate-500">
        {lang === 'en' ? 'Health tips and clinic news.' : 'Sehat ki maloomat aur clinic ki khabrein.'}
      </p>
      {loading && <p className="card mt-6 text-sm text-slate-500">{t('common.loading')}</p>}
      {!loading && posts.length === 0 && (
        <p className="card mt-6 text-sm text-slate-500">
          {lang === 'en' ? 'No articles yet.' : 'Abhi koi article nahi hai.'}
        </p>
      )}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {posts.map(p => (
          <Link key={p.id} to={`/blog/${p.slug}`} className="card block overflow-hidden transition hover:border-teal-600">
            <span className="mb-4 block h-1.5 w-12 rounded-full bg-teal-600" aria-hidden="true" />
            {p.cover_image ? (
              <img
                src={p.cover_image}
                alt=""
                loading="lazy"
                className="mb-4 h-40 w-full rounded-xl object-cover"
                onError={e => { e.currentTarget.style.display = 'none' }}
              />
            ) : null}
            <p className="text-xs text-slate-400">{(p.created_at || '').slice(0, 10)} · {p.author || 'Sehat Clinic'}</p>
            <h2 className="mt-2 font-bold text-slate-900">{p.title}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{excerptFor(p)}</p>
            <span className="mt-3 inline-block text-sm font-semibold text-teal-700">
              {lang === 'en' ? 'Read more →' : 'Poora parhein →'}
            </span>
          </Link>
        ))}
      </div>
    </div>
  )
}
