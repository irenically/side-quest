import '@fontsource-variable/inter'
import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/barlow-condensed/latin-800-italic.css'
import React from 'react'
import ReactDOM from 'react-dom/client'
import { RecipeBookApp } from './RecipeBookApp'
import './style.css'

document.documentElement.dataset.theme = localStorage.getItem('recipe-book-theme') || 'dark'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode><RecipeBookApp /></React.StrictMode>,
)
