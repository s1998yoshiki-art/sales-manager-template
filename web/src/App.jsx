import Sales from './pages/Sales'
import './App.css'

function App() {
  return (
    <div className="app">
      <header className="app-header">
        <div>
          <h1 className="app-title">営業管理</h1>
          <p className="app-subtitle">HP制作営業先リスト</p>
        </div>
      </header>
      <main className="app-main">
        <Sales />
      </main>
    </div>
  )
}

export default App
