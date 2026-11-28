import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { AuthProvider } from './context/AuthContext'
import App from './App'
import { LimiteErro } from './components/PaginaErro'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LimiteErro>
      <AuthProvider>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </AuthProvider>
    </LimiteErro>
  </StrictMode>,
)
