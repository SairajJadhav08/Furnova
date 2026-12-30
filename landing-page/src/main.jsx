import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/anek-latin'
import './styles.css'
import { loadCatalogue, loadSession } from './data.js'
import { StoreProvider } from './store.jsx'
import App from './App.jsx'

const root = createRoot(document.getElementById('root'))

function Offline({ message }) {
  return (
    <main className="offline">
      <h1>The shop couldn’t load</h1>
      <p>{message}</p>
      <button type="button" className="btn" onClick={start}>Try again</button>
      {import.meta.env.DEV && <p className="note">Developers: start the backend with “npm start” in the backend folder.</p>}
    </main>
  )
}

async function start() {
  try {
    const [session] = await Promise.all([loadSession(), loadCatalogue()])
    root.render(
      <StrictMode>
        <BrowserRouter>
          <StoreProvider session={session}><App /></StoreProvider>
        </BrowserRouter>
      </StrictMode>,
    )
  } catch (error) {
    root.render(<Offline message={error.message} />)
  }
}
start()
