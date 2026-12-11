import { useState, useEffect } from 'react'
import ProductCard from './components/ProductCard'
import AuthModal from './components/AuthModal'
import ProfileModal from './components/ProfileModal'
import { supabase } from './lib/supabase'

const CATS = ['All','Phones','Clothes','Shoes','Bags','Beauty','Electronics','Home','Cars','Property','Jobs','Services','Food','Kids','Other']
const SELL_CATS = ['Phones','Clothes','Shoes','Bags','Beauty','Electronics','Home','Cars','Property','Jobs','Services','Food','Kids','Other']
const COUNTRIES = ['Zambia','USA','Afghanistan','Albania','Algeria','Angola','Argentina','Australia','Austria','Belgium','Benin','Botswana','Brazil','Burkina Faso','Burundi','Cameroon','Canada','Chad','Chile','China','Colombia','Congo','Croatia','Cyprus','Denmark','Ethiopia','France','Germany','Ghana','Greece','India','Indonesia','Italy','Kenya','Malawi','Mozambique','Namibia','Nigeria','Portugal','South Africa','Spain','Tanzania','Uganda','United Kingdom','Zimbabwe']

const DEFAULT_AVATAR = 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=300&q=80'

const mapProfile = (authUser, profile) => ({
  id: authUser.id,
  email: authUser.email || '',
  name: profile?.display_name || authUser.user_metadata?.name || authUser.email?.split('@')[0] || 'Shopline User',
  bio: profile?.bio || '',
  country: profile?.country || 'Zambia',
  town: profile?.town || '',
  phone: profile?.phone || '',
  pic: profile?.avatar_url || DEFAULT_AVATAR,
  verified: Boolean(authUser.email_confirmed_at || authUser.confirmed_at),
  verificationMethod: 'email',
  verificationTarget: authUser.email || ''
})

const mapProduct = (row) => ({
  id: row.id,
  owner_id: row.owner_id,
  owner: row.owner_id,
  title: row.title,
  description: row.description || '',
  price: String(row.price),
  category: row.category,
  country: row.country,
  location: row.location,
  image: row.image_url || DEFAULT_AVATAR,
  phone: row.profiles?.phone || '',
  sellerName: row.profiles?.display_name || 'Shopline seller',
  verifiedSeller: true
})

const loadProfile = async (authUser) => {
  const { data, error } = await supabase
    .from('profiles')
    .select('display_name, bio, country, town, phone, avatar_url')
    .eq('id', authUser.id)
    .maybeSingle()
  if (error) throw error
  if (data) return mapProfile(authUser, data)

  const { data: createdProfile, error: createError } = await supabase
    .from('profiles')
    .upsert({
      id: authUser.id,
      display_name: authUser.user_metadata?.name || authUser.email?.split('@')[0] || 'Shopline User'
    })
    .select('display_name, bio, country, town, phone, avatar_url')
    .single()
  if (createError) throw createError
  return mapProfile(authUser, createdProfile)
}

const uploadImage = async (image, userId) => {
  if (!image?.startsWith('data:')) return image || null

  const blob = await fetch(image).then(response => response.blob())
  if (blob.size > 3 * 1024 * 1024) throw new Error('Image must be under 3MB.')
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(blob.type)) {
    throw new Error('Use a JPG, PNG, WebP, or GIF image.')
  }

  const extension = blob.type.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg'
  const path = `${userId}/${crypto.randomUUID()}.${extension}`
  const { error } = await supabase.storage.from('product-images').upload(path, blob, {
    contentType: blob.type,
    upsert: false
  })
  if (error) throw error
  return supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl
}

export default function App() {
  const [products, setProducts] = useState([])
  const [user, setUser] = useState(null)
  const [appReady, setAppReady] = useState(false)
  const [appError, setAppError] = useState('')
  const [showSell, setShowSell] = useState(false)
  const [showAuth, setShowAuth] = useState(false)
  const [showProfile, setShowProfile] = useState(false)
  const [authMode, setAuthMode] = useState('login')
  const [search, setSearch] = useState('')
  const [cat, setCat] = useState('All')
  const [editing, setEditing] = useState(null)
  const [title, setTitle] = useState('')
  const [desc, setDesc] = useState('')
  const [price, setPrice] = useState('')
  const [sellCat, setSellCat] = useState('Phones')
  const [country, setCountry] = useState('Zambia')
  const [town, setTown] = useState('Chipata')
  const [image, setImage] = useState('')
  const [imgPreview, setImgPreview] = useState('')
  const [contact, setContact] = useState('')
  const [pass, setPass] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [loading, setLoading] = useState(false)
  const [editName, setEditName] = useState('')
  const [editBio, setEditBio] = useState('')
  const [editCountry, setEditCountry] = useState('Zambia')
  const [editTown, setEditTown] = useState('')
  const [editPhone, setEditPhone] = useState('')
  const [editPic, setEditPic] = useState('')

  useEffect(() => {
    if (!supabase) {
      setAppError('Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to the deployment environment.')
      setAppReady(true)
      return
    }

    try {
      localStorage.removeItem('shopline_accounts')
      localStorage.removeItem('shopline_user')
      localStorage.removeItem('shopline_verification')
    } catch {
      // Browser storage may be disabled.
    }

    let active = true
    const fetchProducts = async () => {
      const { data, error } = await supabase
        .from('marketplace_products')
        .select('*, profiles!marketplace_products_owner_id_fkey(display_name, phone)')
        .order('created_at', { ascending: false })
      if (error) throw error
      if (active) setProducts((data || []).map(mapProduct))
    }

    const subscription = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return
      if (event === 'INITIAL_SESSION') return
      if (!session?.user) {
        setUser(null)
        return
      }

      window.setTimeout(async () => {
        try {
          const nextUser = await loadProfile(session.user)
          if (active) setUser(nextUser)
        } catch (error) {
          if (active) setAppError(error.message)
        }
      }, 0)
    }).data.subscription

    const initialize = async () => {
      try {
        const { data, error } = await supabase.auth.getSession()
        if (error) throw error
        if (data.session?.user) setUser(await loadProfile(data.session.user))
        await fetchProducts()
      } catch (error) {
        setAppError(error.message)
      } finally {
        if (active) setAppReady(true)
      }
    }
    initialize()

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  const resetSell = () => {
    setTitle('')
    setDesc('')
    setPrice('')
    setSellCat('Phones')
    setCountry('Zambia')
    setTown('Chipata')
    setImage('')
    setImgPreview('')
    setEditing(null)
    setShowSell(false)
  }

  const handleImageUpload = (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (file.size > 3 * 1024 * 1024) {
      alert('Image must be under 3MB.')
      return
    }

    const reader = new FileReader()
    reader.onload = () => {
      setImage(reader.result)
      setImgPreview(reader.result)
    }
    reader.readAsDataURL(file)
  }

  const handleAuth = async () => {
    const email = contact.trim().toLowerCase()
    if (!email || !pass) {
      alert('Enter your email address and password.')
      return
    }
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      alert('Enter a valid email address.')
      return
    }
    if (authMode === 'signup' && pass.length < 8) {
      alert('Use a password with at least 8 characters.')
      return
    }

    setLoading(true)
    try {
      if (!supabase) throw new Error('Supabase is not configured.')
      if (authMode === 'login') {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password: pass })
        if (error?.code === 'email_not_confirmed') {
          const { error: resendError } = await supabase.auth.resend({
            type: 'signup',
            email,
            options: { emailRedirectTo: window.location.origin }
          })
          if (resendError) throw resendError
          alert('Your email is not confirmed yet. We sent you a new confirmation link.')
          return
        }
        if (error) throw error
        if (data.user) setUser(await loadProfile(data.user))
        setShowAuth(false)
        setContact('')
        setPass('')
        return
      }

      const { data, error } = await supabase.auth.signUp({
        email,
        password: pass,
        options: {
          data: { name: email.split('@')[0] },
          emailRedirectTo: window.location.origin
        }
      })
      if (error) throw error
      if (data.session?.user) setUser(await loadProfile(data.session.user))
      setShowAuth(false)
      setContact('')
      setPass('')
      alert(data.session
        ? 'Account created successfully.'
        : 'Check your email to confirm your account, then log in.')
    } catch (error) {
      alert(error.message || 'Authentication failed.')
    } finally {
      setLoading(false)
    }
  }

  const resendConfirmation = async () => {
    if (!user?.email || !supabase) return
    setLoading(true)
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: user.email,
        options: { emailRedirectTo: window.location.origin }
      })
      if (error) throw error
      alert('A new confirmation link has been sent to your email.')
    } catch (error) {
      alert(error.message || 'Could not resend the confirmation email.')
    } finally {
      setLoading(false)
    }
  }

  const handlePost = async () => {
    if (!title || !price) {
      alert('Add a title and price before posting.')
      return
    }
    const numericPrice = Number(price.toString().replace(/[^\d.]/g, ''))
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      alert('Enter a valid price greater than zero.')
      return
    }

    if (!user) {
      setShowAuth(true)
      return
    }

    if (!user.verified) {
      alert('Confirm your email address before posting a listing.')
      return
    }

    setLoading(true)
    try {
      const imageUrl = await uploadImage(imgPreview || image, user.id)
      const product = {
        owner_id: user.id,
        title: title.trim(),
        description: desc.trim(),
        price: numericPrice,
        category: sellCat,
        country: country || 'Zambia',
        location: town || 'Chipata',
        image_url: imageUrl
      }
      const request = editing
        ? supabase.from('marketplace_products').update(product).eq('id', editing.id)
        : supabase.from('marketplace_products').insert(product)
      const { data, error } = await request
        .select('*, profiles!marketplace_products_owner_id_fkey(display_name, phone)')
        .single()
      if (error) throw error
      const savedProduct = mapProduct(data)
      setProducts(prev => editing
        ? prev.map(item => item.id === savedProduct.id ? savedProduct : item)
        : [savedProduct, ...prev])
      resetSell()
    } catch (error) {
      alert(error.message || 'Could not save this listing.')
    } finally {
      setLoading(false)
    }
  }

  const onEdit = (product) => {
    setEditing(product)
    setTitle(product.title)
    setDesc(product.description || '')
    setPrice(product.price.toString().replace(/K|,/g, ''))
    setSellCat(product.category || 'Other')
    setCountry(product.country || 'Zambia')
    setTown(product.location || 'Chipata')
    setImage(product.image || '')
    setImgPreview(product.image || '')
    setShowSell(true)
  }

  const onDelete = async (product) => {
    if (!window.confirm(`Delete ${product.title}?`)) return
    const { error } = await supabase.from('marketplace_products').delete().eq('id', product.id)
    if (error) {
      alert(error.message || 'Could not delete this listing.')
      return
    }
    setProducts(prev => prev.filter(item => item.id !== product.id))
  }

  const openProfile = () => {
    if (!user) {
      setShowAuth(true)
      return
    }

    setEditName(user.name || '')
    setEditBio(user.bio || '')
    setEditCountry(user.country || 'Zambia')
    setEditTown(user.town || '')
    setEditPhone(user.phone || '')
    setEditPic(user.pic || '')
    setShowProfile(true)
  }

  const saveProfile = async () => {
    if (!user) return
    setLoading(true)
    try {
      const avatarUrl = await uploadImage(editPic, user.id)
      const { data, error } = await supabase.from('profiles').update({
        display_name: editName.trim() || user.name,
        bio: editBio,
        country: editCountry || 'Zambia',
        town: editTown,
        phone: editPhone,
        avatar_url: avatarUrl
      }).eq('id', user.id).select().single()
      if (error) throw error
      setUser({
        ...user,
        name: data.display_name,
        bio: data.bio,
        country: data.country,
        town: data.town,
        phone: data.phone,
        pic: data.avatar_url || DEFAULT_AVATAR
      })
      setShowProfile(false)
    } catch (error) {
      alert(error.message || 'Could not save your profile.')
    } finally {
      setLoading(false)
    }
  }

  const handleLogout = async () => {
    if (!window.confirm('Log out?')) return
    const { error } = await supabase.auth.signOut()
    if (error) {
      alert(error.message || 'Could not log out.')
      return
    }
    setShowProfile(false)
  }

  const filtered = products.filter(item => {
    const haystack = `${item.title} ${item.description || ''} ${item.category || ''}`.toLowerCase()
    const matchesSearch = haystack.includes(search.toLowerCase())
    const matchesCategory = cat === 'All' || item.category === cat || item.title.toLowerCase().includes(cat.toLowerCase())
    return matchesSearch && matchesCategory
  })

  const verificationLabel = user?.verified
    ? 'Email confirmed'
    : 'Confirm your email to sell'

  if (!appReady) {
    return <div style={{ padding: '40px', textAlign: 'center' }}>Loading Shopline...</div>
  }

  if (!supabase) {
    return <div style={{ maxWidth: '600px', margin: '80px auto', padding: '24px', fontFamily: 'system-ui' }}>
      <h1>Shopline needs configuration</h1>
      <p>{appError}</p>
    </div>
  }

  return (
    <div style={{ minHeight: '100vh', background: '#f0f9f0', fontFamily: 'system-ui' }}>
      <header style={{ position: 'sticky', top: 0, zIndex: 50, background: '#fff', padding: '10px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 1px 0 #e5e7eb' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 900, fontSize: '20px', color: '#111' }}>
          <span style={{ background: '#22c55e', color: '#fff', width: '32px', height: '32px', borderRadius: '10px', display: 'grid', placeItems: 'center' }}>S</span>
          <span>Shopline Global</span>
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <button onClick={() => { setCat('All'); window.scrollTo(0, 0) }} style={{ background: '#f3f4f6', color: '#111', border: 'none', borderRadius: '20px', padding: '7px 16px', fontWeight: '700', fontSize: '13px', cursor: 'pointer' }}>
            Home
          </button>
          <button onClick={() => {
            if (!user) { setShowAuth(true); return }
            if (!user.verified) {
              resendConfirmation()
              return
            }
            setShowSell(true)
          }} style={{ background: '#16a34a', color: '#fff', border: 'none', borderRadius: '20px', padding: '7px 14px', fontWeight: '800', fontSize: '13px', cursor: 'pointer' }}>
            {user ? (user.verified ? 'Sell Now' : 'Confirm email') : 'Join to Sell'}
          </button>
          {user ? (
            <img onClick={openProfile} src={user.pic || 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=100&q=80'} alt="profile" style={{ width: '34px', height: '34px', borderRadius: '50%', border: user.verified ? '2px solid #16a34a' : '2px solid #f59e0b', objectFit: 'cover', cursor: 'pointer' }} />
          ) : (
            <button onClick={() => setShowAuth(true)} style={{ background: '#111827', color: '#fff', border: 'none', borderRadius: '20px', padding: '7px 14px', fontWeight: '800', fontSize: '13px', cursor: 'pointer' }}>
              Login
            </button>
          )}
        </div>
      </header>

      <div style={{ margin: '10px 12px', background: '#fff', borderRadius: '16px', padding: '14px', textAlign: 'center', border: '1px solid #e5e7eb', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
        <div style={{ fontSize: '16px', fontWeight: '900', color: '#111827' }}>Welcome to Shopline Global 🌍</div>
        <div style={{ fontSize: '13px', color: '#6b7280', marginTop: '4px', lineHeight: '1.4' }}>
          The World&apos;s Open Market — Buy &amp; Sell Anything, Anywhere.<br />
          <b>100% Free • Trusted • Email-confirmed sellers</b>
        </div>
      </div>

      {appError && (
        <div role="alert" style={{ margin: '0 12px 10px', padding: '12px', borderRadius: '10px', background: '#fef2f2', color: '#991b1b' }}>
          {appError}
        </div>
      )}

      {user && (
        <div style={{ margin: '0 12px 10px', background: user.verified ? '#ecfdf5' : '#fff7ed', border: `1px solid ${user.verified ? '#a7f3d0' : '#fdba74'}`, borderRadius: '12px', padding: '10px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
          <div>
            <div style={{ fontSize: '12px', color: '#475569', fontWeight: '700' }}>Account status</div>
            <div style={{ fontSize: '15px', fontWeight: '800', color: '#111827' }}>{verificationLabel}</div>
          </div>
          {!user.verified && (
            <button onClick={resendConfirmation} disabled={loading} style={{ background: '#f59e0b', color: '#fff', border: 'none', borderRadius: '10px', padding: '8px 12px', fontWeight: '800', cursor: 'pointer' }}>
              Resend email
            </button>
          )}
        </div>
      )}

      <div style={{ padding: '0 14px' }}>
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search products or categories..." style={{ width: '100%', padding: '12px 18px', borderRadius: '30px', border: '1.5px solid #d1d5db', background: '#fff', fontSize: '14px', boxSizing: 'border-box' }} />
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', justifyContent: 'center', padding: '12px 10px' }}>
        {CATS.map(category => (
          <button key={category} onClick={() => setCat(category)} style={{ padding: '6px 14px', borderRadius: '20px', border: '1px solid #e5e7eb', background: cat === category ? '#16a34a' : '#fff', color: cat === category ? '#fff' : '#111827', fontWeight: '700', cursor: 'pointer' }}>
            {category}
          </button>
        ))}
      </div>

      <div style={{ margin: '0 12px', border: '1.5px dashed #facc15', background: '#fffef0', borderRadius: '4px', padding: '8px', textAlign: 'center', fontSize: '13px', color: '#6b7280' }}>📍 Ad Space</div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', padding: '12px' }}>
        {filtered.map(product => (
          <ProductCard key={product.id} pr={product} user={user} onEdit={onEdit} onDelete={onDelete} />
        ))}
      </div>
      {filtered.length === 0 && !appError && (
        <p style={{ padding: '8px 16px', textAlign: 'center', color: '#475569' }}>No listings match your search yet.</p>
      )}

      {showSell && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div style={{ background: '#fff', width: '100%', maxWidth: '420px', borderRadius: '20px', padding: '20px', position: 'relative', maxHeight: '90vh', overflowY: 'auto' }}>
            <button onClick={resetSell} style={{ position: 'absolute', right: '14px', top: '14px', width: '32px', height: '32px', borderRadius: '50%', border: '1.5px solid #000', background: '#000', color: '#fff', fontWeight: '900', cursor: 'pointer' }}>×</button>
            <h3 style={{ margin: '0 0 14px', fontSize: '19px', fontWeight: '900' }}>{editing ? 'Edit Product' : '+ Sell Product'}</h3>
            <input value={title} onChange={e => setTitle(e.target.value)} placeholder="Product name" style={{ width: '100%', padding: '14px', borderRadius: '12px', border: '2px solid #e5e7eb', marginBottom: '10px', boxSizing: 'border-box' }} />
            <textarea value={desc} onChange={e => setDesc(e.target.value)} placeholder="Description" rows={2} style={{ width: '100%', padding: '14px', borderRadius: '12px', border: '2px solid #e5e7eb', marginBottom: '10px', resize: 'vertical', boxSizing: 'border-box' }} />
            <select value={sellCat} onChange={e => setSellCat(e.target.value)} style={{ width: '100%', padding: '14px', borderRadius: '12px', border: '2px solid #16a34a', marginBottom: '10px', background: '#f0fdf4', boxSizing: 'border-box' }}>
              {SELL_CATS.map(category => (
                <option key={category} value={category}>{category}</option>
              ))}
            </select>
            <select value={country} onChange={e => setCountry(e.target.value)} style={{ width: '100%', padding: '14px', borderRadius: '12px', border: '2px solid #2563eb', marginBottom: '10px', background: '#eff6ff', boxSizing: 'border-box' }}>
              {COUNTRIES.map(item => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
            <input value={price} onChange={e => setPrice(e.target.value)} placeholder="Price e.g. 2800" style={{ width: '100%', padding: '14px', borderRadius: '12px', border: '2px solid #e5e7eb', marginBottom: '10px', boxSizing: 'border-box' }} />
            <input value={town} onChange={e => setTown(e.target.value)} placeholder="Town e.g. Chipata" style={{ width: '100%', padding: '14px', borderRadius: '12px', border: '2px solid #e5e7eb', marginBottom: '10px', boxSizing: 'border-box' }} />
            <div style={{ marginBottom: '14px' }}>
              {(imgPreview || image) && (
                <img src={imgPreview || image} alt="preview" style={{ width: '100%', height: '160px', objectFit: 'cover', borderRadius: '12px', border: '2px solid #00b14f' }} />
              )}
              <label style={{ display: 'block', marginTop: '10px', background: '#eef2ff', padding: '10px 12px', borderRadius: '10px', color: '#111827', fontWeight: '800', textAlign: 'center', cursor: 'pointer' }}>
                Upload image
                <input type="file" accept="image/*" onChange={handleImageUpload} style={{ display: 'none' }} />
              </label>
            </div>
            <button onClick={handlePost} disabled={loading} style={{ width: '100%', padding: '14px', borderRadius: '14px', border: 'none', background: '#16a34a', color: '#fff', fontWeight: '900', fontSize: '16px', cursor: 'pointer', opacity: loading ? 0.7 : 1 }}>
              {loading ? 'Saving...' : editing ? 'Update Product' : 'Post Product'}
            </button>
          </div>
        </div>
      )}

      {showAuth && (
        <AuthModal
          contact={contact}
          setContact={setContact}
          pass={pass}
          setPass={setPass}
          showPass={showPass}
          setShowPass={setShowPass}
          onLogin={handleAuth}
          onClose={() => setShowAuth(false)}
          loading={loading}
          authMode={authMode}
          setAuthMode={setAuthMode}
        />
      )}

      {showProfile && (
        <ProfileModal
          user={user}
          editName={editName}
          setEditName={setEditName}
          editBio={editBio}
          setEditBio={setEditBio}
          editCountry={editCountry}
          setEditCountry={setEditCountry}
          editTown={editTown}
          setEditTown={setEditTown}
          editPhone={editPhone}
          setEditPhone={setEditPhone}
          editPic={editPic}
          setEditPic={setEditPic}
          countries={COUNTRIES}
          onSave={saveProfile}
          onClose={() => setShowProfile(false)}
          onLogout={handleLogout}
          onVerify={resendConfirmation}
          loading={loading}
        />
      )}
    </div>
  )
}


