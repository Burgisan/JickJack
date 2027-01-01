'use strict';
const express = require('express');
const path = require('path');
const crypto = require('crypto');

module.exports = function createAdminRouter(pool, wss, send) {
  const router = express.Router();
  const sessions = new Map();
  const attempts = new Map();
  const secret = () => process.env.ADMIN_SECRET || '';

  function auth(req, res, next) {
    const token = String(req.headers.authorization || '').replace(/^Bearer /i, '');
    const session = sessions.get(token);
    if (!session || session.expires < Date.now()) {
      if (token) sessions.delete(token);
      return res.status(401).json({ error: 'Admin session expired. Sign in again.' });
    }
    next();
  }

  function constantEqual(a, b) {
    const x = Buffer.from(String(a));
    const y = Buffer.from(String(b));
    return x.length === y.length && crypto.timingSafeEqual(x, y);
  }

  router.get('/', (_req, res) => res.sendFile(path.join(__dirname, 'admin.html')));

  router.post('/api/login', (req, res) => {
    const ip = req.ip || 'unknown';
    const now = Date.now();
    const attempt = attempts.get(ip) || { count: 0, until: now };
    if (now - attempt.until > 600000) { attempt.count = 0; attempt.until = now; }
    if (attempt.count >= 8) return res.status(429).json({ error: 'Too many attempts. Wait ten minutes.' });
    const expected = secret();
    if (!expected || !constantEqual(req.body && req.body.secret || '', expected)) {
      attempt.count++;
      attempts.set(ip, attempt);
      return res.status(401).json({ error: 'Invalid admin secret.' });
    }
    attempts.delete(ip);
    const token = crypto.randomBytes(32).toString('hex');
    sessions.set(token, { expires: now + 8 * 60 * 60 * 1000 });
    res.json({ token, expiresIn: 28800 });
  });

  router.get('/api/overview', auth, async (_req, res) => {
    try {
      const q = await pool.query("SELECT COUNT(*)::int AS users, COALESCE(SUM(bankroll),0)::bigint AS chips, COUNT(*) FILTER (WHERE is_suspended AND (suspended_until IS NULL OR suspended_until>NOW()))::int AS suspended, COUNT(*) FILTER (WHERE created_at>NOW()-INTERVAL '24 hours')::int AS new_today FROM duel_users");
      const a = await pool.query("SELECT COUNT(*)::int AS claims FROM duel_ad_rewards WHERE created_at>NOW()-INTERVAL '24 hours'");
      res.json({ ...q.rows[0], claims: Number(a.rows[0].claims) });
    } catch (e) {
      console.error('Admin overview failed', e);
      res.status(500).json({ error: 'Could not load overview.' });
    }
  });

  router.get('/api/users', auth, async (req, res) => {
    try {
      const q = String(req.query.q || '').trim().slice(0, 80);
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
      const result = await pool.query("SELECT u.id,u.username,u.bankroll,u.wins,u.losses,u.draws,u.net,u.current_streak,u.best_streak,u.biggest_pot,u.most_cards_win,u.comeback_wins,(u.is_suspended AND (u.suspended_until IS NULL OR u.suspended_until>NOW())) AS is_suspended,u.suspension_reason,u.suspended_until,u.created_at,(SELECT COUNT(*) FROM duel_ad_rewards a WHERE a.user_id=u.id AND a.created_at>NOW()-INTERVAL '24 hours')::int AS rewards_used FROM duel_users u WHERE ($1='' OR u.username ILIKE '%'||$1||'%' OR u.id::text=$1) ORDER BY u.created_at DESC LIMIT $2", [q, limit]);
      res.json({ users: result.rows.map(u => ({
        ...u, id: String(u.id), bankroll: Number(u.bankroll), wins: Number(u.wins), losses: Number(u.losses), draws: Number(u.draws), net: Number(u.net),
        current_streak: Number(u.current_streak || 0), best_streak: Number(u.best_streak || 0), biggest_pot: Number(u.biggest_pot || 0),
        most_cards_win: Number(u.most_cards_win || 0), comeback_wins: Number(u.comeback_wins || 0), rewards_used: Number(u.rewards_used || 0)
      })) });
    } catch (e) {
      console.error('Admin users failed', e);
      res.status(500).json({ error: 'Could not load users.' });
    }
  });

  router.get('/api/users/:id', auth, async (req, res) => {
    try {
      const q = await pool.query('SELECT id,username,bankroll,wins,losses,draws,net,current_streak,best_streak,biggest_pot,most_cards_win,comeback_wins,(is_suspended AND (suspended_until IS NULL OR suspended_until>NOW())) AS is_suspended,suspension_reason,suspended_until,created_at FROM duel_users WHERE id=$1', [req.params.id]);
      if (!q.rows.length) return res.status(404).json({ error: 'User not found.' });
      const a = await pool.query("SELECT COUNT(*)::int AS used FROM duel_ad_rewards WHERE user_id=$1 AND created_at>NOW()-INTERVAL '24 hours'", [req.params.id]);
      res.json({ user: { ...q.rows[0], id: String(q.rows[0].id), rewards_used: Number(a.rows[0].used) } });
    } catch (e) {
      console.error('Admin user detail failed', e);
      res.status(400).json({ error: 'Invalid user ID.' });
    }
  });

  router.patch('/api/users/:id', auth, async (req, res) => {
    const id = req.params.id;
    const body = req.body || {};
    const allowed = ['bankroll', 'wins', 'losses', 'draws', 'net', 'current_streak', 'best_streak', 'biggest_pot', 'most_cards_win', 'comeback_wins'];
    const updates = [];
    const values = [id];
    const changed = {};
    for (const key of allowed) {
      if (!Object.prototype.hasOwnProperty.call(body, key)) continue;
      const n = Number(body[key]);
      if (!Number.isSafeInteger(n) || (n < 0 && key !== 'net') || Math.abs(n) > 9000000000000) {
        return res.status(400).json({ error: 'Invalid value for ' + key + '.' });
      }
      values.push(n);
      updates.push(key + '=$' + values.length);
      changed[key] = n;
    }
    if (Object.prototype.hasOwnProperty.call(body, 'is_suspended')) {
      if (typeof body.is_suspended !== 'boolean') return res.status(400).json({ error: 'Invalid suspension value.' });
      values.push(body.is_suspended);
      updates.push('is_suspended=$' + values.length);
      changed.is_suspended = body.is_suspended;
      const reason = String(body.suspension_reason || '').slice(0, 500);
      values.push(reason);
      updates.push('suspension_reason=$' + values.length);
      changed.suspension_reason = reason;
      let until = null;
      if (body.suspended_until) {
        const d = new Date(body.suspended_until);
        if (!Number.isFinite(d.getTime())) return res.status(400).json({ error: 'Invalid suspension expiry.' });
        until = d.toISOString();
      }
      values.push(until);
      updates.push('suspended_until=$' + values.length);
      changed.suspended_until = until;
    }
    if (!updates.length) return res.status(400).json({ error: 'No editable fields supplied.' });
    try {
      const q = await pool.query('UPDATE duel_users SET ' + updates.join(',') + ' WHERE id=$1 RETURNING id,username,bankroll,wins,losses,draws,net,current_streak,best_streak,biggest_pot,most_cards_win,comeback_wins,is_suspended,suspension_reason,suspended_until,created_at', values);
      if (!q.rows.length) return res.status(404).json({ error: 'User not found.' });
      await pool.query('INSERT INTO duel_admin_audit(admin_action,target_user_id,details) VALUES($1,$2,$3::jsonb)', ['update_user', id, JSON.stringify(changed)]);
      if (changed.is_suspended === true) {
        for (const client of wss.clients) {
          if (client.user && String(client.user.id) === String(id)) {
            send(client, 'error', { message: 'This account has been suspended.' });
            client.close(4003, 'Account suspended');
          }
        }
      }
      res.json({ user: { ...q.rows[0], id: String(q.rows[0].id) } });
    } catch (e) {
      console.error('Admin update failed', e);
      res.status(500).json({ error: 'Could not update user.' });
    }
  });

  router.post('/api/users/:id/reset-rewards', auth, async (req, res) => {
    try {
      const exists = await pool.query('SELECT id FROM duel_users WHERE id=$1', [req.params.id]);
      if (!exists.rows.length) return res.status(404).json({ error: 'User not found.' });
      const q = await pool.query('DELETE FROM duel_ad_rewards WHERE user_id=$1', [req.params.id]);
      await pool.query('INSERT INTO duel_admin_audit(admin_action,target_user_id,details) VALUES($1,$2,$3::jsonb)', ['reset_reward_capacity', req.params.id, JSON.stringify({ deleted: Number(q.rowCount || 0) })]);
      res.json({ ok: true, deleted: Number(q.rowCount || 0) });
    } catch (e) {
      console.error('Admin reward reset failed', e);
      res.status(500).json({ error: 'Could not reset reward capacity.' });
    }
  });

  router.get('/api/audit', auth, async (_req, res) => {
    try {
      const q = await pool.query('SELECT a.id,a.admin_action,a.target_user_id,a.details,a.created_at,u.username FROM duel_admin_audit a LEFT JOIN duel_users u ON u.id=a.target_user_id ORDER BY a.created_at DESC LIMIT 40');
      res.json({ events: q.rows.map(x => ({ ...x, id: String(x.id), target_user_id: x.target_user_id ? String(x.target_user_id) : null })) });
    } catch (e) {
      res.status(500).json({ error: 'Could not load audit log.' });
    }
  });

  router.post('/api/logout', auth, (req, res) => {
    const token = String(req.headers.authorization || '').replace(/^Bearer /i, '');
    sessions.delete(token);
    res.json({ ok: true });
  });

  return router;
};
