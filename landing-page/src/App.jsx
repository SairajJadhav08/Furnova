import { useEffect } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigationType } from 'react-router-dom'
import { Header } from './Header.jsx'
import { Footer } from './ui.jsx'
import Home from './pages/Home.jsx'
import { Product, Products } from './pages/Products.jsx'
import Bundles from './pages/Bundles.jsx'
import Plan from './pages/Plan.jsx'
import { Condition, HowItWorks, Questions, Rules, WaitlistPage } from './pages/Info.jsx'
import { Cart, Checkout, Requests, Wishlist } from './pages/Order.jsx'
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
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/requests" element={<Requests />} />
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
