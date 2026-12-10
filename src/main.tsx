import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { AuthProvider } from './context/AuthContext'
import App from './App'
import { LimiteErro } from './components/PaginaErro'
import FeedbackScc from './components/FeedbackScc'
import { FilaUploadsProvider } from './context/FilaUploads'
import './index.css'
import './modernizacao.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LimiteErro>
      <AuthProvider>
        <BrowserRouter>
          <FilaUploadsProvider>
            <App />
            <FeedbackScc />
          </FilaUploadsProvider>
        </BrowserRouter>
      </AuthProvider>
    </LimiteErro>
  </StrictMode>,
)
