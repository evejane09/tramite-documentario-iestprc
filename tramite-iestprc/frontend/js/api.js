const API_URL = 'https://tramite-documentario-iestprc.onrender.com/api';

// Semana 10: Uso de async/await y Fetch API
async function apiFetch(endpoint, options = {}) {
  const token = localStorage.getItem('token'); // Semana 9: localStorage
  
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers
  };
  
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_URL}${endpoint}`, { ...options, headers });
  const data = await response.json();
  
  if (!response.ok) {
    throw new Error(data.error || 'Error en la peticiÃ³n');
  }
  return data;
}