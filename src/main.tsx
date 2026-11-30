import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { AuthProvider } from './context/AuthContext'
import App from './App'
import { LimiteErro } from './components/PaginaErro'
import FeedbackScc from './components/FeedbackScc'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LimiteErro>
      <AuthProvider>
        <BrowserRouter>
          <App />
          <FeedbackScc />
        </BrowserRouter>
      </AuthProvider>
    </LimiteErro>
  </StrictMode>,
)
