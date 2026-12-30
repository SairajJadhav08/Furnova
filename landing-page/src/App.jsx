import { Suspense, lazy, useEffect } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigationType } from 'react-router-dom'
import { Header } from './Header.jsx'
import { useStore } from './store.jsx'
import { Footer } from './ui.jsx'
import Home from './pages/Home.jsx'
import { Product, Products } from './pages/Products.jsx'
import Bundles from './pages/Bundles.jsx'
import Plan from './pages/Plan.jsx'
import { Condition, HowItWorks, Questions, Rules, WaitlistPage } from './pages/Info.jsx'
import { Cart, Checkout, Wishlist } from './pages/Order.jsx'
import SignIn from './pages/SignIn.jsx'
import Account from './pages/Account.jsx'
import NotFound from './pages/NotFound.jsx'

function ScrollToTop() {
  const { pathname, hash } = useLocation()
  const type = useNavigationType()
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView()
    else if (type !== 'POP') window.scrollTo(0, 0)
  }, [pathname, hash])
  return null
}

const Admin = lazy(() => import('./pages/Admin.jsx')) // customers never download the team page

// Sends a visitor to sign in first, then back to the page they wanted.
function Private({ children }) {
  const { user } = useStore()
  const { pathname, search } = useLocation()
  return user?.complete ? children : <Navigate to={`/login?next=${encodeURIComponent(pathname + search)}`} replace />
}

export default function App() {
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <ScrollToTop />
      <Header />
      <main id="main" tabIndex={-1}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/products" element={<Products />} />
          <Route path="/products/:id" element={<Product />} />
          <Route path="/bundles" element={<Bundles />} />
          <Route path="/plan" element={<Plan />} />
          <Route path="/how-it-works" element={<HowItWorks />} />
          <Route path="/condition" element={<Condition />} />
          <Route path="/rules" element={<Rules />} />
          <Route path="/questions" element={<Questions />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/checkout" element={<Private><Checkout /></Private>} />
          <Route path="/login" element={<SignIn />} />
          <Route path="/account/:tab?" element={<Private><Account /></Private>} />
          <Route path="/admin" element={<Private><Suspense fallback={null}><Admin /></Suspense></Private>} />
          <Route path="/requests" element={<Navigate to="/account" replace />} />
          <Route path="/wishlist" element={<Wishlist />} />
          <Route path="/my-rental" element={<Navigate to="/cart" replace />} />
          <Route path="/waitlist" element={<WaitlistPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer />
    </>
  )
}
