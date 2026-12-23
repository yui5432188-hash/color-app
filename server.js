const express = require('express');
const { createClient } = require('@supabase/supabase-js');

const app = express();
const PORT = process.env.PORT || 3000;

// Supabase: использовать service_role key (обходит RLS, только на сервере)
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

const COLORS = [
  { name: 'Жёлтый',     hex: '#FFD700' },
  { name: 'Розовый',    hex: '#FF69B4' },
  { name: 'Красный',    hex: '#FF0000' },
  { name: 'Чёрный',     hex: '#000000' },
  { name: 'Серый',      hex: '#808080' },
  { name: 'Зелёный',    hex: '#00C853' },
  { name: 'Голубой',    hex: '#00BFFF' },
  { name: 'Синий',      hex: '#0000FF' },
  { name: 'Оранжевый',  hex: '#FF8C00' },
  { name: 'Фиолетовый', hex: '#8A2BE2' },
  { name: 'Белый',      hex: '#FFFFFF' },
  { name: 'Коричневый', hex: '#8B4513' },
];

app.use(express.json());
app.use(express.static('public'));

app.post('/api/get-color', async (req, res) => {
  const { token } = req.body;
  if (!token) return res.status(400).json({ error: 'token required' });

  // 1. Уже получал?
  const { data: existing } = await supabase
    .from('assignments')
    .select('color_name, color_hex')
    .eq('token', token)
    .maybeSingle();

  if (existing) {
    const { count } = await supabase
      .from('assignments')
      .select('*', { count: 'exact', head: true });
    return res.json({
      name: existing.color_name,
      hex: existing.color_hex,
      remaining: 12 - count
    });
  }

  // 2. Все цвета заняты?
  const { data: all } = await supabase.from('assignments').select('color_name');
  const usedNames = new Set((all || []).map(a => a.color_name));
  const available = COLORS.filter(c => !usedNames.has(c.name));

  if (available.length === 0) {
    return res.status(409).json({ error: 'all colors taken' });
  }

  // 3. Случайный выбор + вставка (повтор при конфликте уникальности)
  for (let attempt = 0; attempt < 5; attempt++) {
    const chosen = available[Math.floor(Math.random() * available.length)];
    const { error } = await supabase.from('assignments').insert({
      token,
      color_name: chosen.name,
      color_hex: chosen.hex
    });

    if (!error) {
      const { count } = await supabase
        .from('assignments')
        .select('*', { count: 'exact', head: true });
      return res.json({ ...chosen, remaining: 12 - count });
    }
    // Ошибка уникальности color_name — кто-то занял, пробуем снова
  }

  res.status(503).json({ error: 'try again' });
});

app.get('/api/status', async (req, res) => {
  const { count } = await supabase
    .from('assignments')
    .select('*', { count: 'exact', head: true });
  res.json({ remaining: 12 - count });
});

// Render требует привязку к 0.0.0.0
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server on port ${PORT}`);
});
