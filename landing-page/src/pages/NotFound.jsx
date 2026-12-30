import { Link } from 'react-router-dom'
import { PageHead, useTitle } from '../ui.jsx'

export default function NotFound() {
  useTitle('Page not found')
  return (
    <>
      <PageHead title="We couldn’t find that page">The link may be old, or the product may have changed.</PageHead>
      <p className="wrap section"><Link className="btn" to="/products">Browse products</Link></p>
    </>
  )
}
