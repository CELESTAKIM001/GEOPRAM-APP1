import React from 'react';
import Dashboard from './Dashboard';

function App() {
  const apiBaseUrl = process.env.REACT_APP_API_URL || '';
  const socketUrl = process.env.REACT_APP_SOCKET_URL || apiBaseUrl;

  return (
    <div className="App">
      <Dashboard apiBaseUrl={apiBaseUrl} socketUrl={socketUrl} />
    </div>
  );
}

export default App;
