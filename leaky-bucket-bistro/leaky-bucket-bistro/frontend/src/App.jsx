import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { API_URL } from './config';

export default function App() {
  const [menu, setMenu] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [q, setQ] = useState('');
  const [user, setUser] = useState({ username: '', password: '' });
  const [review, setReview] = useState('');
  const [order, setOrder] = useState(null);

  useEffect(() => {
    axios.get(`${API_URL}/api/menu`).then(r => setMenu(r.data));
    axios.get(`${API_URL}/api/reviews`).then(r => setReviews(r.data));
  }, []);

  const login = async () => {
    const r = await axios.post(`${API_URL}/api/login`, user);
    localStorage.setItem('token', r.data.token); // VULN: token in localStorage
    const next = new URLSearchParams(window.location.search).get('next');
    if (next) window.location = next; // VULN: open redirect
  };

  const search = async () => setMenu((await axios.get(`${API_URL}/api/search?q=${q}`)).data);

  const viewOrder = async (id) => {
    const r = await axios.get(`${API_URL}/api/orders/${id}`, {
      headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
    });
    setOrder(r.data);
  };

  const postReview = async () => {
    await axios.post(`${API_URL}/api/reviews`, { author: user.username || 'anon', body: review });
    setReviews((await axios.get(`${API_URL}/api/reviews`)).data);
  };

  return (
    <div style={{ fontFamily: 'sans-serif', maxWidth: 720, margin: '2rem auto' }}>
      <h1>🪣 Leaky Bucket Bistro</h1>
      <p><i>Our security has more holes than our Swiss cheese.</i></p>

      <h2>Log in</h2>
      <input placeholder="username" onChange={e => setUser({ ...user, username: e.target.value })} />
      <input placeholder="password" onChange={e => setUser({ ...user, password: e.target.value })} />
      <button onClick={login}>Log in</button>

      <h2>Menu</h2>
      <input value={q} onChange={e => setQ(e.target.value)} placeholder="search snacks" />
      <button onClick={search}>Search</button>
      {/* VULN: reflected XSS of search term */}
      <p dangerouslySetInnerHTML={{ __html: q ? `Results for: ${q}` : '' }} />
      <ul>{menu.map(m => <li key={m.id}>{m.name} - ${m.price}</li>)}</ul>

      <h2>Track an order</h2>
      {[1, 2, 3].map(id => <button key={id} onClick={() => viewOrder(id)}>Order #{id}</button>)}
      {order && <pre>{JSON.stringify(order, null, 2)}</pre>}

      <h2>Reviews</h2>
      {/* VULN: stored XSS */}
      {reviews.map(r => <div key={r.id}><b>{r.author}</b>: <span dangerouslySetInnerHTML={{ __html: r.body }} /></div>)}
      <textarea value={review} onChange={e => setReview(e.target.value)} />
      <button onClick={postReview}>Post review</button>
    </div>
  );
}
