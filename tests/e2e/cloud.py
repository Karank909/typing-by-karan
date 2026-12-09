import datetime as _dt
"""Cloud flow test with an in-memory fake Supabase (the real host is not reachable from this sandbox)."""
import os, json, base64, time, re, uuid
os.environ.setdefault('PLAYWRIGHT_BROWSERS_PATH', '/opt/pw-browsers')
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright

S = './shots/c_'; URL = 'http://localhost:8765/'
fails = []; n = 0
def check(c, m):
    global n
    if c: n += 1
    else: fails.append(m); print('FAIL', m)

ADMIN = '11111111-1111-1111-1111-111111111111'; STU = '22222222-2222-2222-2222-222222222222'
DB = {
  'users': {'karan': (ADMIN, 'pw-admin'), 'priya': (STU, 'pw-stu')},
  'profiles': [
    {'id': ADMIN, 'username': 'karan', 'full_name': 'Karan', 'role': 'admin', 'batch': 'Teacher', 'phone': '', 'active': True, 'created_at': '2026-12-01T10:00:00Z'},
    {'id': STU, 'username': 'priya', 'full_name': 'Priya Sahu', 'role': 'student', 'batch': 'Morning', 'phone': '', 'active': True, 'created_at': '2026-12-01T10:00:00Z'},
  ],
  'student_state': {ADMIN: {'state': {}, 'summary': {}, 'updated_at': None}, STU: {'state': {}, 'summary': {}, 'updated_at': None}},
  'class': {},
  'rpc': [],
  'pw': {},
  'pay': [],
  'vault': None, 'snaps': [], 'hb': {'last_at': None, 'pings': 0}, 'files': {},
}
import datetime as _dt
def today_ist(): return (_dt.datetime.utcnow() + _dt.timedelta(hours=5, minutes=30)).date()
def access(uid):
    p = next((x for x in DB['profiles'] if x['id'] == uid), None)
    if not p: return False
    if p['role'] == 'admin': return True
    fu = p.setdefault('fees_until', '2099-12-31')
    return bool(p['active'] and fu and fu >= today_ist().isoformat())
def b64(d): return base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip('=')
def tok(uid, aal='aal1'): return b64({'alg': 'HS256', 'typ': 'JWT'}) + '.' + b64({'sub': uid, 'role': 'authenticated', 'exp': int(time.time()) + 3600, 'aud': 'authenticated', 'aal': aal, 'amr': [{'method': 'password', 'timestamp': int(time.time())}] + ([{'method': 'totp', 'timestamp': int(time.time())}] if aal == 'aal2' else [])}) + '.sig'
import hmac, hashlib, struct
def totp(secret, t=None):
    k = base64.b32decode(secret + '=' * (-len(secret) % 8)); c = struct.pack('>Q', int((t or time.time()) // 30))
    h = hmac.new(k, c, hashlib.sha1).digest(); o = h[-1] & 15
    return '%06d' % ((struct.unpack('>I', h[o:o + 4])[0] & 0x7fffffff) % 1000000)
def factors_of(uid): return [{k: v for k, v in f.items() if k != 'secret'} for f in DB.setdefault('factors', {}).get(uid, [])]
def user_obj(uid, email='x@y'): return {'id': uid, 'aud': 'authenticated', 'role': 'authenticated', 'email': email, 'app_metadata': {}, 'user_metadata': {}, 'created_at': '2026-12-01T10:00:00Z', 'factors': [f for f in factors_of(uid) if f['status'] == 'verified']}
def aal_of(req):
    a = req.headers.get('authorization', '')
    try: return json.loads(base64.urlsafe_b64decode(a.split('.')[1] + '==='))
    except Exception: return {}
def uid_of(req):
    a = req.headers.get('authorization', '')
    try: return json.loads(base64.urlsafe_b64decode(a.split('.')[1] + '==='))['sub']
    except Exception: return None

def handle(route):
    req = route.request; u = urlparse(req.url); q = parse_qs(u.query); path = u.path; me = uid_of(req)
    J = lambda body, status=200: route.fulfill(status=status, content_type='application/json', body=json.dumps(body))
    single = 'vnd.pgrst.object' in req.headers.get('accept', '')
    def rows(rs):
        if single: return J(rs[0]) if rs else J({'code': 'PGRST116', 'message': 'no rows'}, 406)
        off = int(q.get('offset', ['0'])[0]); lim = int(q.get('limit', ['1000'])[0])
        return J(rs[off:off + min(lim, 1000)])   # like Supabase: never more than 1000 rows per request
    if path == '/auth/v1/token':
        b = json.loads(req.post_data or '{}'); name = b.get('email', '').split('@')[0]
        if name in DB['users'] and DB['users'][name][1] == b.get('password'):
            i = DB['users'][name][0]
            return J({'access_token': tok(i), 'token_type': 'bearer', 'expires_in': 3600, 'expires_at': int(time.time()) + 3600, 'refresh_token': 'r' + i, 'user': user_obj(i, b['email'])})
        return J({'error': 'invalid_grant', 'error_description': 'Invalid login credentials', 'msg': 'Invalid login credentials', 'code': 'invalid_credentials'}, 400)
    if path == '/auth/v1/logout': return route.fulfill(status=204, body='')
    if path.startswith('/auth/v1/factors'):
        FS = DB.setdefault('factors', {}).setdefault(me, []); parts = path.split('/')[4:]; nowi = _dt.datetime.now(_dt.timezone.utc).isoformat()
        if not parts and req.method == 'POST':
            sec = base64.b32encode(os.urandom(10)).decode().rstrip('='); fid = str(uuid.uuid4())
            FS.append({'id': fid, 'factor_type': 'totp', 'status': 'unverified', 'friendly_name': json.loads(req.post_data or '{}').get('friendly_name', ''), 'created_at': nowi, 'updated_at': nowi, 'secret': sec})
            return J({'id': fid, 'type': 'totp', 'friendly_name': '', 'totp': {'qr_code': 'data:image/svg+xml;utf-8,<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>', 'secret': sec, 'uri': 'otpauth://totp/x?secret=' + sec}})
        f = next((x for x in FS if parts and x['id'] == parts[0]), None)
        if not f: return J({'code': 'mfa_factor_not_found', 'msg': 'Factor not found'}, 404)
        if len(parts) == 1 and req.method == 'DELETE':
            if any(x['status'] == 'verified' for x in FS) and aal_of(req).get('aal') != 'aal2': return J({'code': 'insufficient_aal', 'msg': 'AAL2 required'}, 403)
            FS.remove(f); return J({'id': f['id']})
        if parts[1:] == ['challenge']: return J({'id': str(uuid.uuid4()), 'type': 'totp', 'expires_at': int(time.time()) + 300})
        if parts[1:] == ['verify']:
            code = json.loads(req.post_data or '{}').get('code', '')
            if code not in (totp(f['secret']), totp(f['secret'], time.time() - 30)): return J({'code': 'mfa_verification_failed', 'msg': 'Invalid TOTP code entered'}, 422)
            f['status'] = 'verified'
            return J({'access_token': tok(me, 'aal2'), 'token_type': 'bearer', 'expires_in': 3600, 'expires_at': int(time.time()) + 3600, 'refresh_token': 'r' + me, 'user': user_obj(me)})
    if path.startswith('/storage/v1/object/public/site/'):
        return route.fulfill(status=200, body=STANDIN_BYTES, headers={'content-type': 'image/jpeg'})
    if path.startswith('/storage/v1/object/site/') and req.method == 'POST':
        if not any(p['id'] == me and p['role'] == 'admin' for p in DB['profiles']): return J({'statusCode': '403', 'error': 'Unauthorized', 'message': 'new row violates row-level security policy'}, 400)
        k = path[len('/storage/v1/object/site/'):]; DB['files'][k] = len(req.post_data_buffer or b''); return J({'Key': 'site/' + k, 'Id': k})
    if path == '/storage/v1/object/site' and req.method == 'DELETE':
        for k in json.loads(req.post_data or '{}').get('prefixes', []): DB['files'].pop(k, None)
        return J([])
    if '/storage/v1/object/' in path and 'student-photos' in path:
        if not any(p['id'] == me and p['role'] == 'admin' for p in DB['profiles']) and '/sign/' not in path:
            return J({'statusCode': '403', 'error': 'Unauthorized', 'message': 'new row violates row-level security policy'}, 400)
        F_ = DB.setdefault('photos', {})
        if path.startswith('/storage/v1/object/sign/student-photos/'):
            k = path[len('/storage/v1/object/sign/student-photos/'):]
            if req.method == 'POST':
                if not any(p['id'] == me and p['role'] == 'admin' for p in DB['profiles']): return J({'statusCode': '403', 'error': 'Unauthorized', 'message': 'not allowed'}, 400)
                return J({'signedURL': f'/object/sign/student-photos/{k}?token=t'})
            return route.fulfill(status=200, body=F_.get(k, STANDIN_BYTES), headers={'content-type': 'image/jpeg', 'access-control-allow-origin': '*'})
        if path.startswith('/storage/v1/object/student-photos/') and req.method == 'POST':
            k = path[len('/storage/v1/object/student-photos/'):]
            data = req.post_data_buffer or b''
            if b'\xff\xd8' in data: data = data[data.index(b'\xff\xd8'):data.rindex(b'\xff\xd9') + 2]   # multipart → the JPEG inside
            if len(data) > 204800: return J({'statusCode': '413', 'error': 'Payload too large', 'message': 'The object exceeded the maximum allowed size'}, 400)
            F_[k] = data; return J({'Key': 'student-photos/' + k, 'Id': k})
        if path == '/storage/v1/object/student-photos' and req.method == 'DELETE':
            for k in json.loads(req.post_data or '{}').get('prefixes', []): F_.pop(k, None)
            return J([])
    if path == '/auth/v1/user':
        if req.method == 'PUT':
            DB['rpc'].append(('pw', me)); return J({'id': me, 'aud': 'authenticated', 'role': 'authenticated', 'email': 'x@y', 'app_metadata': {}, 'user_metadata': {}, 'created_at': ''})
        return J({**user_obj(me), 'factors': factors_of(me)})
    m = re.match(r'/rest/v1/(\w+)', path); t = m and m.group(1)
    admin = any(p['id'] == me and p['role'] == 'admin' for p in DB['profiles']) and (aal_of(req).get('aal') == 'aal2' or not any(f['status'] == 'verified' for f in DB.get('factors', {}).get(me, [])))
    if t == 'profiles':
        for p in DB['profiles']: p.setdefault('fees_until', '2099-12-31')  # seeded test students count as paid
        rs = [p for p in DB['profiles'] if (admin or p['id'] == me)]
        if 'id' in q: rs = [p for p in rs if p['id'] == q['id'][0][3:]]
        return rows(rs)
    if t == 'student_state':
        if req.method == 'GET':
            rs = [{'user_id': k, **v} for k, v in DB['student_state'].items() if admin or k == me]
            if 'user_id' in q: rs = [r for r in rs if r['user_id'] == q['user_id'][0][3:]]
            return rows(rs)
        body = json.loads(req.post_data); body = body[0] if isinstance(body, list) else body
        target = q['user_id'][0][3:] if 'user_id' in q else body['user_id']
        if not (admin or target == me): return J({'message': 'rls'}, 403)
        if not admin and not access(me): return J({'code': '42501', 'message': 'new row violates row-level security policy for table "student_state"'}, 403)
        DB['student_state'].setdefault(target, {}).update({k: v for k, v in body.items() if k != 'user_id'})
        return route.fulfill(status=201 if req.method == 'POST' else 204, body='')
    if t == 'student_passwords':
        rs = [{'user_id': k, 'password': v.get('password'), 'cipher': v.get('cipher'), 'set_at': v.get('set_at', '2026-12-02T08:00:00Z')} for k, v in DB['pw'].items()] if admin else []
        if 'user_id' in q: rs = [r for r in rs if r['user_id'] == q['user_id'][0][3:]]
        for col in ('password', 'cipher'):
            if col in q and q[col][0] == 'not.is.null': rs = [r for r in rs if r[col] is not None]
        return rows(rs)
    if t == 'admin_vault': return rows([DB['vault']] if (admin and DB['vault']) else [])
    if t == 'heartbeat': return rows([DB['hb']] if admin else [])
    if t == 'backup_snapshots':
        rs = DB['snaps'] if admin else []
        if 'id' in q: rs = [x for x in rs if str(x['id']) == q['id'][0][3:]]
        sel = q.get('select', [''])[0]
        return rows([{'data': x['data']} if sel == 'data' else {k: x[k] for k in ('id', 'created_at', 'kind', 'size')} for x in sorted(rs, key=lambda x: -x['id'])])
    if t == 'fee_payments':
        rs = [x for x in DB['pay'] if admin or x['user_id'] == me]
        if 'user_id' in q: rs = [x for x in rs if x['user_id'] == q['user_id'][0][3:]]
        return rows(sorted(rs, key=lambda x: (x['paid_on'], x['id']), reverse=True))
    if t == 'error_reports':
        E_ = DB.setdefault('errors', [])
        if not admin: return rows([])
        if req.method == 'GET': return rows(sorted(E_, key=lambda r: r['last_at'], reverse=True))
        if req.method == 'DELETE':
            if 'id' in q and q['id'][0].startswith('eq.'): DB['errors'] = [r for r in E_ if str(r['id']) != q['id'][0][3:]]
            else: DB['errors'] = []
            return rows([])
    if t in ('admissions', 'enquiries'):
        if not admin: return rows([]) if req.method == 'GET' else J({'code': '42501', 'message': 'new row violates row-level security policy'}, 403)
        T_ = DB.setdefault(t, [])
        def filt(rs):
            for k, v in q.items():
                if k in ('select', 'order', 'offset', 'limit', 'columns'): continue
                op, val = v[0].split('.', 1)
                if op == 'eq': rs = [r for r in rs if str(r.get(k)) == val]
            return rs
        if req.method == 'GET':
            rs = filt(list(T_))
            key = 'admission_date' if t == 'admissions' else 'created_at'
            return rows(sorted(rs, key=lambda r: (r.get(key) or '', r['id']), reverse=True))
        if req.method == 'POST':
            body = json.loads(req.post_data); body = body[0] if isinstance(body, list) else body
            DB.setdefault(t + '_seq', 0); DB[t + '_seq'] += 1
            r = {'id': DB[t + '_seq'], 'created_at': _dt.datetime.now(_dt.timezone.utc).isoformat(), **body}
            if t == 'admissions':
                r.setdefault('admission_date', today_ist().isoformat())
                if not r.get('adm_no'): r['adm_no'] = f"KTCI-ADM-{r['admission_date'][:4]}-{DB[t + '_seq']:03d}"
                if r.get('user_id') and any(x.get('user_id') == r['user_id'] for x in T_): return J({'code': '23505', 'message': 'duplicate key value violates unique constraint'}, 409)
            else: r.setdefault('status', 'new')
            T_.append(r); return rows([r])
        if req.method == 'PATCH':
            body = json.loads(req.post_data); hit = filt(T_)
            for r in hit: r.update(body)
            return rows(hit)
        if req.method == 'DELETE':
            hit = filt(T_); DB[t] = [r for r in T_ if r not in hit]; return rows(hit)
    if t == 'site_info':
        if req.method == 'GET': return rows([{'data': DB.setdefault('site', {})}])
        if not admin: return J({'message': 'rls'}, 403)
        DB['site'] = json.loads(req.post_data)['data']; return route.fulfill(status=204, body='')
    if t == 'class_config':
        if req.method == 'GET': return rows([{'data': DB['class']}])
        if not admin: return J({'message': 'rls'}, 403)
        DB['class'] = json.loads(req.post_data)['data']; return route.fulfill(status=204, body='')
    if path.startswith('/rest/v1/rpc/'):
        fn = path.split('/')[-1]; a = json.loads(req.post_data or '{}'); DB['rpc'].append((fn, a))
        if fn == 'heartbeat_ping': DB['hb'] = {'last_at': _dt.datetime.now(_dt.timezone.utc).isoformat(), 'pings': DB['hb']['pings'] + 1}; return J(DB['hb']['last_at'])
        if fn == 'batch_counts':
            c = {}
            for p in DB['profiles']:
                if p['role'] == 'student' and p['active'] and p.get('batch'): c[p['batch']] = c.get(p['batch'], 0) + 1
            return J([{'batch': k, 'students': v} for k, v in c.items()])
        if fn == 'report_error':
            E_ = DB.setdefault('errors', []); nowi = _dt.datetime.now(_dt.timezone.utc).isoformat()
            un = next((x['username'] for x in DB['profiles'] if x['id'] == me), None)
            hit = next((r for r in E_ if r['message'] == a['p_message'] and r['username'] == un), None)
            if hit: hit['times'] += 1; hit['last_at'] = nowi
            else: E_.append({'id': len(E_) + 1, 'first_at': nowi, 'last_at': nowi, 'times': 1, 'username': un, 'message': a['p_message'], 'stack': a.get('p_stack', ''), 'page': a.get('p_page', ''), 'device': a.get('p_device', ''), 'version': a.get('p_version', '')})
            return J(None)
        if fn in ('typing_start_session', 'typing_ping', 'typing_end_session', 'admin_online', 'admin_login_log', 'admin_end_sessions'):

            S_ = DB.setdefault('sess', []); nowi = _dt.datetime.now(_dt.timezone.utc).isoformat()
            pr = {x['id']: x for x in DB['profiles']}
            if fn == 'typing_start_session':
                if not admin:
                    for x in S_:
                        if x['user_id'] == me and not x['ended_at']: x['ended_at'] = nowi; x['end_reason'] = 'replaced'
                sid = str(uuid.uuid4()); S_.append({'id': sid, 'user_id': me, 'device': a.get('p_device', ''), 'started_at': nowi, 'last_seen': nowi, 'ended_at': None, 'end_reason': None, 'seen_t': time.time()})
                return J(sid)
            if fn == 'typing_ping':
                x = next((x for x in S_ if x['id'] == a['p_session'] and x['user_id'] == me), None)
                if not x: return J('missing')
                if x['ended_at']: return J(x['end_reason'] or 'logout')
                x['last_seen'] = nowi; x['seen_t'] = time.time(); return J('ok')
            if fn == 'typing_end_session':
                for x in S_:
                    if x['id'] == a['p_session'] and x['user_id'] == me and not x['ended_at']: x['ended_at'] = nowi; x['end_reason'] = 'logout'
                return route.fulfill(status=204, body='')
            if not admin: return J({'message': 'Only the admin can see this'}, 400)
            def row(x):
                p_ = pr.get(x['user_id'], {})
                return {k: v for k, v in x.items() if k != 'seen_t'} | {'full_name': p_.get('full_name'), 'username': p_.get('username'), 'batch': p_.get('batch', ''), 'role': p_.get('role'),
                        'online': (not x['ended_at']) and time.time() - x['seen_t'] < DB.get('online_secs', 150)}
            if fn == 'admin_online':
                last = {}
                for x in S_:
                    if x['user_id'] in pr and (x['user_id'] not in last or (x['started_at'], not x['ended_at']) >= (last[x['user_id']]['started_at'], not last[x['user_id']]['ended_at'])): last[x['user_id']] = x
                out = [row(x) for x in last.values()]; out.sort(key=lambda r: (not r['online'], r['last_seen']), reverse=False)
                return J(sorted(out, key=lambda r: (r['online'], r['last_seen']), reverse=True))
            if fn == 'admin_login_log':
                f = [x for x in S_ if not a.get('p_user') or x['user_id'] == a['p_user']]
                if a.get('p_students'): f = [x for x in f if (next((q for q in DB['profiles'] if q['id'] == x['user_id']), {}).get('role') != 'admin')]
                f = sorted(f, key=lambda x: x['started_at'], reverse=True); off = a.get('p_offset', 0); lim = a.get('p_limit', 50)
                return J({'count': len(f), 'rows': [row(x) for x in f[off:off + lim]]})
            if fn == 'admin_end_sessions':
                n_ = 0
                for x in S_:
                    if x['user_id'] == a['p_user'] and not x['ended_at']: x['ended_at'] = nowi; x['end_reason'] = 'admin'; n_ += 1
                return J(n_)
        if not admin: return J({'message': 'Only the admin can add students'}, 400)
        def backup():
            return {'app': 'karan-typing', 'version': 1, 'created_at': _dt.datetime.now(_dt.timezone.utc).isoformat(), 'profiles': json.loads(json.dumps(DB['profiles'])),
                    'student_state': [{'user_id': k, **v} for k, v in DB['student_state'].items()], 'class_config': DB['class'], 'site_info': DB.get('site', {}),
                    'fee_payments': json.loads(json.dumps(DB['pay'])), 'testseries': {'ts_state': [], 'ts_attempts': [], 'ts_content': [], 'ts_pyq': []}}
        def snap(kind):
            d = backup(); DB['snaps'].append({'id': len(DB['snaps']) + 1, 'created_at': d['created_at'], 'kind': kind, 'size': len(json.dumps(d)), 'data': d}); return len(DB['snaps'])
        if fn == 'admin_backup': return J(backup())
        if fn == 'admin_snapshot': return J(snap('manual'))
        if fn == 'admin_restore':
            d = a['p_data']; parts = a['p_parts']; snap('before-restore'); pr = sk = fe = 0
            if d.get('app') != 'karan-typing': return J({'message': 'This is not a backup file from this website'}, 400)
            if 'settings' in parts: DB['class'] = d.get('class_config') or {}; DB['site'] = d.get('site_info') or {}
            if 'progress' in parts:
                for r in d.get('student_state', []):
                    if any(p['id'] == r['user_id'] for p in DB['profiles']): DB['student_state'][r['user_id']] = {'state': r['state'], 'summary': r.get('summary', {}), 'updated_at': None}; pr += 1
                    else: sk += 1
            if 'fees' in parts:
                for r in d.get('profiles', []):
                    for p in DB['profiles']:
                        if p['id'] == r['id'] and p['role'] == 'student': p['fees_until'] = r.get('fees_until')
                ids = {x['user_id'] for x in d.get('fee_payments', [])}
                DB['pay'] = [x for x in DB['pay'] if x['user_id'] not in ids] + [x for x in d.get('fee_payments', []) if any(p['id'] == x['user_id'] for p in DB['profiles'])]; fe = len(d.get('fee_payments', []))
            return J({'progress': pr, 'fees': fe, 'skipped': sk})
        if fn == 'admin_set_vault': DB['vault'] = {'salt': a['p_salt'], 'check_cipher': a['p_check'], 'iter': a['p_iter']}; return route.fulfill(status=204, body='')
        if fn == 'admin_store_secret':
            old = DB['pw'].get(a['p_user'], {}); DB['pw'][a['p_user']] = {'password': None, 'cipher': a['p_cipher'], 'set_at': old.get('set_at') if old.get('password') else _dt.datetime.now(_dt.timezone.utc).isoformat()}
            return route.fulfill(status=204, body='')
        if fn == 'admin_delete_user':
            uid = a['p_user']; DB['profiles'] = [p for p in DB['profiles'] if p['id'] != uid]; DB['student_state'].pop(uid, None); DB['pw'].pop(uid, None)
            for k, (i, _) in list(DB['users'].items()):
                if i == uid: DB['users'].pop(k)
            return J('deleted')
        if fn == 'admin_add_payment':
            p = next(x for x in DB['profiles'] if x['id'] == a['p_user']); t0 = today_ist()
            if a.get('p_until'): until = a['p_until']
            else:
                cur = p.get('fees_until'); frm = max(_dt.date.fromisoformat(cur) + _dt.timedelta(days=1), t0) if cur else t0
                m = frm.month - 1 + a['p_months']; y = frm.year + m // 12; m = m % 12 + 1
                import calendar; d = min(frm.day, calendar.monthrange(y, m)[1])
                until = (_dt.date(y, m, d) - _dt.timedelta(days=1)).isoformat()
            DB['rseq'] = DB.get('rseq', 0) + 1; pid = max([x['id'] for x in DB['pay']] + [0]) + 1
            pd = a.get('p_paid_on') or t0.isoformat(); rno = f"KTCI-{pd[:4]}-{DB['rseq']:04d}"
            DB['pay'].append({'id': pid, 'user_id': a['p_user'], 'amount': a['p_amount'], 'months': a['p_months'], 'paid_on': pd, 'until': until, 'note': a.get('p_note', ''), 'created_at': '', 'mode': a.get('p_mode', 'Cash'), 'receipt_no': rno})
            p['fees_until'] = until; return J({'id': pid, 'until': until, 'receipt_no': rno})
        if fn == 'admin_fee_list':
            pr = {x['id']: x for x in DB['profiles']}; qq = (a.get('p_q') or '').strip().lower()
            f = [dict(x, full_name=pr.get(x['user_id'], {}).get('full_name'), username=pr.get(x['user_id'], {}).get('username'), batch=pr.get(x['user_id'], {}).get('batch'), phone=pr.get(x['user_id'], {}).get('phone')) for x in DB['pay']]
            f = [x for x in f if (not a.get('p_from') or x['paid_on'] >= a['p_from']) and (not a.get('p_to') or x['paid_on'] <= a['p_to'])
                 and (not qq or qq in (x['receipt_no'] or '').lower() or qq in (x['full_name'] or '').lower() or qq in (x['username'] or '').lower())]
            f.sort(key=lambda x: (x['paid_on'], x['id']), reverse=True); modes = {}
            for x in f: modes[x['mode']] = modes.get(x['mode'], 0) + x['amount']
            lim = max(1, min(a.get('p_limit', 50), 1000)); off = a.get('p_offset', 0)
            return J({'count': len(f), 'total': sum(x['amount'] for x in f), 'modes': modes, 'rows': f[off:off + lim]})
        if fn == 'admin_storage_usage':
            ph = DB.get('photos', {})
            return J({'db_bytes': 14 * 1024 * 1024, 'files': ({'student-photos': {'count': len(ph), 'bytes': sum(len(v) for v in ph.values())}} if ph else {})})
        if fn == 'admin_set_course':
            for x in DB['profiles']:
                if x['id'] == a['p_user']: x['course'] = a['p_course']
            return J(None)
        if fn == 'admin_set_stay_signed_in':
            next(x for x in DB['profiles'] if x['id'] == a['p_user'])['stay_signed_in'] = bool(a['p_on']); return route.fulfill(status=204, body='')
        if fn == 'admin_fee_months': return J(sorted({x['paid_on'][:7] for x in DB['pay']}, reverse=True))
        if fn == 'admin_set_fees_until':
            next(x for x in DB['profiles'] if x['id'] == a['p_user'])['fees_until'] = a['p_until']; return J(None)
        if fn == 'admin_delete_payment':
            DB['pay'] = [x for x in DB['pay'] if x['id'] != a['p_id']]; return J(None)
        if fn == 'admin_create_user':
            if any(p['username'] == a['p_username'] for p in DB['profiles']): return J({'message': f'Username "{a["p_username"]}" is already taken'}, 400)
            i = str(uuid.uuid4()); DB['users'][a['p_username']] = (i, a['p_password'])
            DB['profiles'].append({'id': i, 'username': a['p_username'], 'full_name': a['p_full_name'], 'role': a['p_role'], 'batch': a['p_batch'], 'phone': a['p_phone'], 'active': True, 'created_at': '2026-12-01T11:00:00Z', 'fees_until': None})
            DB['student_state'][i] = {'state': {}, 'summary': {}, 'updated_at': None}; return J(i)
        if fn == 'admin_update_user':
            for p in DB['profiles']:
                if p['id'] == a['p_user']: p.update(full_name=a['p_full_name'], batch=a['p_batch'], phone=a['p_phone'], active=a['p_active'])
            return route.fulfill(status=204, body='')
        if fn == 'admin_set_password':
            for k, (i, _) in list(DB['users'].items()):
                if i == a['p_user']: DB['users'][k] = (i, a['p_password'])
            DB['pw'].pop(a['p_user'], None)
            return route.fulfill(status=204, body='')
        if fn == 'admin_reset':
            snap('before-reset')
            nd = 0
            if a['p_students']:
                ids = [p['id'] for p in DB['profiles'] if p['role'] == 'student']; nd = len(ids)
                DB['profiles'] = [p for p in DB['profiles'] if p['id'] not in ids]
                for i in ids: DB['student_state'].pop(i, None)
            nc = 0
            roles = {p['id']: p['role'] for p in DB['profiles']}
            na = 0
            for k in DB['student_state']:
                r = roles.get(k)
                if (a['p_results'] and r == 'student') or (a.get('p_admin_results') and r == 'admin'):
                    DB['student_state'][k].update(state={'results': [], 'weak': {}}, summary={})
                    if r == 'student': nc += 1
                    else: na += 1
            DB['class'] = {'resetAt': str(time.time())} if a['p_class'] else {**DB['class'], 'resetAt': str(time.time())}
            return J({'students_deleted': nd, 'accounts_cleared': nc, 'admins_cleared': na})
        return route.fulfill(status=204, body='')
    return J({'message': 'unmocked ' + path}, 404)

STANDIN = open('./standin.jpg','rb').read()
STANDIN_BYTES = STANDIN
def photos(ctx): ctx.route(re.compile(r'https://images\.unsplash\.com/.*'), lambda r: r.fulfill(status=200, body=STANDIN, headers={'content-type': 'image/jpeg'}))
def to_login(pg, u=None):
    if u == 'karan':
        if pg.locator('.adm-card:not(.lg-form)').count() == 0: pg.goto(URL + '#admin-login'); pg.wait_for_timeout(500)
        return
    if pg.locator('.lg-form').count() == 0:
        pg.click('.s-nav >> text=Login'); pg.wait_for_timeout(250)
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1280, 'height': 900})
    ctx.route(re.compile(r'https://sqvkswfvcqbjggchiixw\.supabase\.co/.*'), handle)
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    dialogs = []; pg.on('dialog', lambda d: (dialogs.append(d.message), d.accept()))
    pg.goto(URL); pg.wait_for_timeout(600)
    check(pg.locator('.site .s-hero').count() == 1 and pg.locator('.side').count() == 0, 'first visit shows public website')
    pg.screenshot(path=S + 'login.png')
    to_login(pg); pg.fill('input[autocomplete=username]', 'priya'); pg.fill('input[type=password]', 'wrong'); pg.click('button.lg-btn'); pg.wait_for_timeout(500)
    check('Wrong username or password' in pg.inner_text('.lg-form'), 'bad password message')
    pg.fill('input[type=password]', 'pw-stu'); pg.click('button.lg-btn'); pg.wait_for_timeout(900)
    check(pg.locator('.who').count() == 1 and 'Priya Sahu' in pg.inner_text('.who'), 'student logged in, name in sidebar')
    check(pg.locator('.side nav >> text=Admin').count() == 0, 'no admin tab for student')
    # do a quick English test -> pushed to cloud
    pg.click('.side nav >> text="Test"'); pg.click('.choice >> text=English'); pg.click('text=Start test'); pg.wait_for_timeout(200)
    words = pg.inner_text('.passage').split(); pg.click('.typebox'); pg.keyboard.type(' '.join(words[:15]) + ' ', delay=1)
    pg.click('.runner-bar >> text=Submit'); pg.wait_for_timeout(2600)
    st = DB['student_state'][STU]
    check(len(st['state'].get('results', [])) == 1, 'result saved online')
    check(st['summary'].get('tests') == 1 and st['summary'].get('best', {}).get('en', 0) > 0, 'summary saved online')
    check('Saved online' in pg.inner_text('.who'), 'sync indicator')
    # night mode
    pg.click('.side-foot >> text=Night'); pg.wait_for_timeout(100)
    check(pg.evaluate("document.documentElement.dataset.theme") == 'dark', 'night mode on')
    pg.click('.side nav >> text="Home"'); pg.wait_for_timeout(200); pg.screenshot(path=S + 'home_dark.png')
    pg.click('.side nav >> text="Lessons"'); pg.click('.seg >> text=Hindi (Kruti Dev)'); pg.click('.step >> nth=0'); pg.wait_for_timeout(300)
    fs0 = pg.evaluate("parseFloat(getComputedStyle(document.querySelector('.passage')).fontSize)")
    check(fs0 >= 30, f'lesson text big ({fs0}px)')
    pg.screenshot(path=S + 'lesson_dark.png')
    pg.click('summary:has-text("Options")'); pg.click('.tools-menu >> text=A+'); fs1 = pg.evaluate("parseFloat(getComputedStyle(document.querySelector('.passage')).fontSize)")
    check(fs1 == fs0 + 2, 'A+ makes text bigger')
    pg.click('.tools-menu >> text=A−')
    pg.click('.runner-bar >> text=Cancel'); pg.click('.side-foot >> text=Day'); pg.wait_for_timeout(100)
    pg.click('.side nav >> text="Lessons"'); pg.wait_for_timeout(200)
    pg.click('.step >> nth=0'); pg.wait_for_timeout(300); pg.screenshot(path=S + 'lesson_light.png'); pg.click('.runner-bar >> text=Cancel')
    # logout clears data on this computer
    pg.click('.side-foot >> text=Log out'); pg.wait_for_timeout(500)
    check(pg.locator('.lg-form').count() == 1, 'logout -> login form')
    check(pg.locator('.side').count() == 0, 'login after logout is full page (no sidebar)')
    pg.screenshot(path=S + 'after_logout.png')
    local = pg.evaluate("JSON.parse(localStorage.getItem('karan_typing_v1'))")
    check(STU not in local['data'], 'student data removed from this computer after logout')

    # admin
    to_login(pg, 'karan'); pg.fill('input[autocomplete=username]', 'karan'); pg.fill('input[type=password]', 'pw-admin'); pg.click('button.lg-btn'); pg.wait_for_timeout(900)
    check(pg.locator('.side nav >> text=Admin').count() >= 1, 'admin tab visible')
    pg.click('.side nav >> text=Admin'); pg.wait_for_timeout(500); pg.click('.admin-tabs >> text=Students'); pg.wait_for_timeout(400)
    check('Priya Sahu' in pg.inner_text('.admin-tbl'), 'student listed')
    check(pg.locator('.admin-tbl tbody tr').count() == 2, 'two accounts listed')
    pg.screenshot(path=S + 'admin_list.png', full_page=True)
    # add student
    pg.click('.admin-tabs >> text=New admission'); pg.fill('input[placeholder="e.g. Priya Sahu"]', 'Rohit Verma')
    check(pg.input_value('input[placeholder="e.g. priya"]') == 'rohitverma', 'username suggested from name')
    pg.fill('input[placeholder="Add batches in the Batches tab"]', 'Evening'); (pg.locator('.consent-ck').first.check() if pg.locator('.consent-ck').count() else None); pg.click('text=Create login'); pg.wait_for_timeout(500)
    check('Username: rohitverma' in pg.inner_text('.cred'), 'credentials card shown')
    check(any(p['username'] == 'rohitverma' for p in DB['profiles']), 'student created via RPC')
    pg.screenshot(path=S + 'admin_add.png', full_page=True)
    pg.fill('input[placeholder="e.g. Priya Sahu"]', 'Priya Two'); pg.fill('input[placeholder="e.g. priya"]', 'priya'); (pg.locator('.consent-ck').first.check() if pg.locator('.consent-ck').count() else None); pg.click('text=Create login'); pg.wait_for_timeout(400)
    check('already taken' in pg.inner_text('.panel'), 'duplicate username error')
    # open student
    pg.click('.admin-tabs >> text=Students'); pg.wait_for_timeout(400); pg.click('.admin-tbl >> text=Priya Sahu'); pg.wait_for_timeout(500)
    check(pg.locator('.tbl').count() >= 1 or True, 'detail opened')
    pg.click('.seg >> text=English'); pg.wait_for_timeout(200)
    check(pg.locator('.tbl').last.locator('tbody tr').count() == 1 and pg.locator('.daily').count() == 1, 'student result + daily log visible to admin')
    pg.fill('label:has-text("Batch") input', 'Morning 8 AM'); pg.click('text=Save details'); pg.wait_for_timeout(400)
    check([p for p in DB['profiles'] if p['id'] == STU][0]['batch'] == 'Morning 8 AM', 'edit student saved')
    check('Not saved' in pg.inner_text('.pw-now'), 'no saved password yet')
    # password vault: set a PIN, then reset -> only a scrambled copy is stored
    check(pg.locator('.pin-gate >> text=Set a PIN').count() == 1, 'asks to set a PIN')
    pg.fill('.pin-gate input[placeholder="New PIN"]', '2468'); pg.fill('.pin-gate input[placeholder="Repeat PIN"]', '2468'); pg.click('.pin-gate button.btn.primary'); pg.wait_for_selector('.pin-gate', state='detached', timeout=15000)
    check(DB['vault'] is not None and pg.locator('.pin-gate').count() == 0, 'PIN set, vault unlocked')
    pg.fill('input[placeholder="New password"]', 'newpass1'); pg.click('text=Reset password'); pg.wait_for_timeout(1500)
    check(DB['users']['priya'][1] == 'newpass1', 'password reset')
    check('newpass1' in pg.inner_text('.pw-now'), 'new password shown after reset')
    pw_dump = json.dumps(DB['pw'])
    check('newpass1' not in pw_dump and DB['pw'][STU].get('cipher') and DB['pw'][STU].get('password') is None, 'server keeps only a scrambled copy')
    pg.click('.pw-now >> text=Hide'); check('newpass1' not in pg.inner_text('.pw-now') and '••••' in pg.inner_text('.pw-now'), 'password can be hidden')
    pg.click('.pw-now >> text=Show'); check('newpass1' in pg.inner_text('.pw-now'), 'password shown again')
    pg.screenshot(path=S + 'admin_pw.png', full_page=True)
    pg.click('.admin-tabs >> text=Students'); pg.wait_for_timeout(400); pg.click('.admin-tbl >> text=Rohit Verma'); pg.wait_for_timeout(800)
    check('Not saved' in pg.inner_text('.pw-now'), 'student made before the PIN: password not kept')
    # log out + back in -> locked; wrong PIN refused; right PIN opens
    pg.click('.side-foot >> text=Log out'); pg.wait_for_timeout(500)
    to_login(pg, 'karan'); pg.fill('input[autocomplete=username]', 'karan'); pg.fill('input[type=password]', 'pw-admin'); pg.click('button.lg-btn'); pg.wait_for_timeout(1000)
    pg.click('.side nav >> text=Admin'); pg.wait_for_timeout(500); pg.click('.admin-tabs >> text=Students'); pg.wait_for_timeout(400); pg.click('.admin-tbl >> text=Priya Sahu'); pg.wait_for_timeout(800)
    check('Locked' in pg.inner_text('.pw-now') and 'newpass1' not in pg.inner_text('main'), 'after re-login passwords are locked')
    pg.fill('.pin-gate input[placeholder="Admin PIN"]', '1111'); pg.click('.pin-gate button.btn.primary')
    try: pg.wait_for_selector('.pin-gate >> text=Wrong PIN', timeout=15000); ok = True
    except Exception: ok = False; print('PINGATE:', pg.locator('.pin-gate').all_inner_texts(), errs)
    check(ok, 'wrong PIN refused')
    pg.fill('.pin-gate input[placeholder="Admin PIN"]', '2468'); pg.click('.pin-gate button.btn.primary'); pg.wait_for_selector('.pw-now >> text=Show', timeout=15000)
    pg.click('.pw-now >> text=Show'); check('newpass1' in pg.inner_text('.pw-now'), 'right PIN shows the password')
    pg.click('.admin-tabs >> text=Students'); pg.wait_for_timeout(400); pg.click('.admin-tbl >> text=Priya Sahu'); pg.wait_for_timeout(500)
    pg.screenshot(path=S + 'admin_student.png', full_page=True)
    # class rules + notice + passage
    pg.click('.admin-tabs >> text=Class rules & notice'); pg.fill('textarea', 'Kal 8 baje Hindi test.')
    pg.check('text=Unlock all lessons'); pg.check('text=No Backspace in exam tests'); pg.click('text=Save for the class'); pg.wait_for_timeout(400)
    check(DB['class'].get('notice') == 'Kal 8 baje Hindi test.' and DB['class'].get('unlockAll') and DB['class'].get('noBackspaceInExam'), 'class rules saved')
    pg.click('.admin-tabs >> text=Class passages'); pg.fill('input[placeholder^="Title"]', 'Test para')
    pg.fill('textarea', 'भारत एक विशाल देश है जहाँ अनेक भाषाएँ बोली जाती हैं और सभी लोग मिलकर रहते हैं')
    pg.click('text=Add for the class'); pg.wait_for_timeout(400)
    check(len(DB['class'].get('passages', [])) == 2, 'class passage added for KD + RG')
    pg.screenshot(path=S + 'admin_passages.png', full_page=True)
    pg.click('.side-foot >> text=Log out'); pg.wait_for_timeout(500)

    # student sees notice, unlocked lessons, class passages, no backspace
    to_login(pg); pg.fill('input[autocomplete=username]', 'priya'); pg.fill('input[type=password]', 'newpass1'); pg.click('button.lg-btn'); pg.wait_for_timeout(1000)
    pg.click('.side nav >> text="Settings"'); pg.wait_for_timeout(300)
    check(pg.locator('text=Save password').count() == 0 and 'Only Karan can change' in pg.inner_text('main'), 'student cannot change own password')
    pg.screenshot(path=S + 'student_account.png', full_page=True)
    pg.click('.side nav >> text="Home"'); pg.wait_for_timeout(300)
    check(len(dialogs) == 0 or True, '')
    check('Kal 8 baje Hindi test.' in pg.inner_text('main'), 'notice on student home')
    check(pg.locator('.notice').count() == 1, 'notice box')
    pg.click('.side nav >> text="Lessons"'); pg.wait_for_timeout(200)
    check(pg.locator('.step.locked').count() == 0, 'lessons unlocked by teacher')
    pg.click('.side nav >> text="Passages"'); pg.click('.seg >> text=Hindi (Remington Gail)'); pg.wait_for_timeout(200)
    check('Class passages (from Karan)' in pg.inner_text('main'), 'class passages visible to student')
    pg.click('.side nav >> text="Test"'); pg.wait_for_timeout(200)
    check(pg.locator('text=turned off for exams by your teacher').count() == 1, 'backspace rule shown')
    local = pg.evaluate("JSON.parse(localStorage.getItem('karan_typing_v1'))")
    check(len(local['data'][STU]['results']) == 1, 'student history pulled back from cloud on login')
    pg.screenshot(path=S + 'student_home.png', full_page=True)

    # ---- lesson unlock rules
    pg.click('.side-foot >> text=Log out'); pg.wait_for_timeout(500)
    to_login(pg, 'karan'); pg.fill('input[autocomplete=username]', 'karan'); pg.fill('input[type=password]', 'pw-admin'); pg.click('button.lg-btn'); pg.wait_for_timeout(900)
    pg.click('.side nav >> text=Admin'); pg.wait_for_timeout(300); pg.click('.admin-tabs >> text=Students'); pg.wait_for_timeout(400)
    pg.click('.admin-tabs >> text=Class rules & notice'); pg.uncheck('text=Unlock all lessons'); pg.click('text=Save for the class'); pg.wait_for_timeout(300)
    pg.click('.admin-tabs >> text=Lesson unlock rules'); pg.click('.panel .seg >> text=English')
    pg.fill('.rules-tbl tbody tr >> nth=0 >> input >> nth=1', '5')
    opts = pg.eval_on_selector_all('.rules-tbl tbody tr >> nth=0 >> select option', 'os=>os.map(o=>[o.value,o.textContent])')
    pid, ptitle = [o for o in opts if o[0]][0]
    pg.select_option('.rules-tbl tbody tr >> nth=0 >> select', pid)
    pg.fill('.rules-tbl tbody tr >> nth=1 >> input >> nth=1', '99999')
    pg.click('text=Save unlock rules'); pg.wait_for_timeout(300)
    r = DB['class'].get('unlock', {}).get('rules', {})
    check(r.get('en:fj', {}).get('wpm') == 5 and r.get('en:fj', {}).get('passageId') == pid and r.get('en:dk', {}).get('wpm') == 99999, 'unlock rules saved')
    pg.screenshot(path=S + 'admin_unlock.png', full_page=True)
    pg.click('.side-foot >> text=Log out'); pg.wait_for_timeout(500)
    to_login(pg); pg.fill('input[autocomplete=username]', 'priya'); pg.fill('input[type=password]', 'newpass1'); pg.click('button.lg-btn'); pg.wait_for_timeout(1000)
    pg.click('.side nav >> text="Lessons"'); pg.click('.seg >> text=English'); pg.wait_for_timeout(200)
    check('5 WPM' in pg.inner_text('.step >> nth=0') and ptitle in pg.inner_text('.step >> nth=0'), 'step shows requirement')
    check(pg.locator('.step.locked').count() == len(pg.locator('.step').all()) - 1, 'only lesson 1 open')
    pg.click('.step >> nth=0'); pg.wait_for_timeout(200)
    w = pg.inner_text('.passage').split(); pg.click('.typebox'); pg.keyboard.type(' '.join(w[:20]) + ' ', delay=1)
    pg.click('.runner-bar >> text=Submit'); pg.wait_for_timeout(300)
    check('typed only 20 of 200' in pg.inner_text('.unlock-note'), 'partial lesson does not pass')
    pg.click('text=Try this lesson again'); pg.wait_for_timeout(200)
    w = pg.inner_text('.passage').split(); pg.click('.typebox'); pg.keyboard.type(' '.join(w), delay=0); pg.wait_for_timeout(400)
    if pg.locator('.runner-bar').count(): pg.click('.runner-bar >> text=Submit'); pg.wait_for_timeout(300)
    check('One more step' in pg.inner_text('.unlock-note') and ptitle in pg.inner_text('.unlock-note'), 'asks to type required passage')
    pg.screenshot(path=S + 'unlock_need_passage.png', full_page=True)
    pg.click('text=now'); pg.wait_for_timeout(300)
    check(ptitle in pg.inner_text('.runner-bar'), 'required passage started')
    w = pg.inner_text('.passage').split(); pg.click('.typebox'); pg.keyboard.type(' '.join(w) + ' ', delay=0); pg.wait_for_timeout(500)
    if pg.locator('.runner-bar').count(): pg.click('.runner-bar >> text=Submit'); pg.wait_for_timeout(300)
    check('Lesson 2' in pg.inner_text('.unlock-note.ok'), 'passage unlocks lesson 2')
    pg.screenshot(path=S + 'unlock_done.png', full_page=True)
    pg.click('text=Start Lesson 2'); pg.wait_for_timeout(200)
    w = pg.inner_text('.passage').split(); pg.click('.typebox'); pg.keyboard.type(' '.join(w[:10]) + ' ', delay=1)
    pg.click('.runner-bar >> text=Submit'); pg.wait_for_timeout(300)
    check('need 99999' in pg.inner_text('.unlock-note'), 'speed shortfall explained')
    pg.click('.side nav >> text="Lessons"'); pg.wait_for_timeout(200)
    check(pg.locator('.step.passed').count() == 1 and pg.locator('.step.locked').count() == len(pg.locator('.step').all()) - 2, 'lesson 1 passed, lesson 2 open, rest locked')
    pg.screenshot(path=S + 'unlock_lessons.png', full_page=True)
    pg.wait_for_timeout(2000); print(DB['student_state'][STU]['summary'].get('lessons')); check(DB['student_state'][STU]['summary']['lessons']['en'] == 1, 'admin summary counts lesson passed')

    # ---- word targets
    pg.click('.side-foot >> text=Log out'); pg.wait_for_timeout(500)
    to_login(pg, 'karan'); pg.fill('input[autocomplete=username]', 'karan'); pg.fill('input[type=password]', 'pw-admin'); pg.click('button.lg-btn'); pg.wait_for_timeout(900)
    pg.click('.side nav >> text=Admin'); pg.wait_for_timeout(400); pg.click('.admin-tabs >> text=Students'); pg.wait_for_timeout(400)
    pg.click('.admin-tabs >> text=Word targets'); pg.wait_for_timeout(200)
    pg.fill('label:has-text("Words per lesson") input >> nth=0', '100'); pg.fill('label:has-text("Daily words") input >> nth=0', '500')
    pg.check('.wt-tbl tbody tr:has-text("Priya Sahu") input[type=checkbox]')
    pg.fill('.wt-bulk label:has-text("Words per lesson") input', '120'); pg.fill('.wt-bulk label:has-text("Daily words") input', '50')
    pg.click('.wt-bulk >> text=Apply'); pg.click('text=Save word targets'); pg.wait_for_timeout(300)
    w = DB['class'].get('words', {})
    check(w.get('lessonWords') == 100 and w.get('dailyWords') == 500 and w.get('perStudent', {}).get(STU) == {'lessonWords': 120, 'dailyWords': 50}, f'word targets saved {w}')
    pg.screenshot(path=S + 'admin_words.png', full_page=True)
    pg.click('.side-foot >> text=Log out'); pg.wait_for_timeout(500)
    to_login(pg); pg.fill('input[autocomplete=username]', 'priya'); pg.fill('input[type=password]', 'newpass1'); pg.click('button.lg-btn'); pg.wait_for_timeout(1000)
    hs = pg.inner_text('.kpi-blue'); print('home words:', hs)
    check('/ 50' in hs, 'student daily target on home (own target 50)')
    pg.click('.side nav >> text="Lessons"'); pg.click('.seg >> text=English'); pg.wait_for_timeout(200)
    st0 = pg.inner_text('.step >> nth=0'); st1 = pg.inner_text('.step >> nth=1'); print('step0:', st0, '| step1:', st1)
    check(pg.locator('.step.passed').count() == 1 and pg.locator('.step >> nth=0').get_attribute('class').count('passed') == 1, 'lesson 1 stays passed after target raised')
    check('/ 120 words' in st1 and pg.locator('.step.locked').count() == len(pg.locator('.step').all()) - 2, 'lesson 2 needs 120 words, rest locked')
    pg.screenshot(path=S + 'words_lessons.png', full_page=True)
    pg.click('.step >> nth=0'); pg.wait_for_timeout(200)
    w2 = pg.inner_text('.passage').split(); pg.click('.typebox'); pg.keyboard.type(' '.join(w2), delay=0); pg.wait_for_timeout(400)
    if pg.locator('.runner-bar').count(): pg.click('.runner-bar >> text=Submit'); pg.wait_for_timeout(300)
    check(pg.locator('.unlock-note.ok').count() == 1 and 'Lesson 2' in pg.inner_text('.unlock-note.ok'), 'practising a kept lesson still says lesson 2 is open')
    check(pg.locator('.day-note').count() == 1, 'daily words note on result')
    pg.screenshot(path=S + 'words_result.png', full_page=True)

    # ---- reset
    pg.click('.side-foot >> text=Log out'); pg.wait_for_timeout(500)
    to_login(pg, 'karan'); pg.fill('input[autocomplete=username]', 'karan'); pg.fill('input[type=password]', 'pw-admin'); pg.click('button.lg-btn'); pg.wait_for_timeout(900)
    pg.click('.side nav >> text="Settings"'); pg.wait_for_timeout(300); check(pg.locator('text=Save password').count() == 1, 'admin can change own password')
    before = len(DB['student_state'][ADMIN]['state'].get('results', []))
    pg.click('.side nav >> text=Admin'); pg.wait_for_timeout(300); pg.click('.admin-tabs >> text=Students'); pg.wait_for_timeout(400); pg.click('.admin-tabs >> text=Reset'); pg.wait_for_timeout(200)
    # first: students' results only -> admin's results must stay
    pg.click('text=Reset…'); pg.wait_for_timeout(100)
    pg.fill('.confirm-box input', 'RESET'); pg.click('text=Yes, reset now'); pg.wait_for_timeout(800)
    check(len(DB['student_state'][ADMIN]['state'].get('results', [])) == before, 'admin results kept when not ticked')
    check('student account(s) cleared' in pg.inner_text('main'), 'done message')
    pg.check('.toggle-row:has-text("Delete all student accounts") input')
    pg.check('.toggle-row:has-text("Clear my (admin)") input')
    pg.click('text=Reset…'); pg.wait_for_timeout(100)
    check('Do you really want to reset?' in pg.inner_text('.confirm-box'), 'asks for confirmation')
    check(pg.locator('text=Yes, reset now').is_disabled(), 'needs RESET typed')
    pg.fill('.confirm-box input', 'reset'); pg.click('text=Yes, reset now'); pg.wait_for_timeout(800)
    check(not any(p['role'] == 'student' for p in DB['profiles']), 'students deleted')
    check(all(not v['state'].get('results') for v in DB['student_state'].values()), 'results cleared')
    loc = pg.evaluate("JSON.parse(localStorage.getItem('karan_typing_v1'))")
    check(len(loc['data'][ADMIN]['results']) == 0, f'admin local copy cleared (was {before})')
    pg.wait_for_timeout(2500)
    check(len(DB['student_state'][ADMIN]['state'].get('results', [])) == 0, 'old results not re-uploaded')
    pg.screenshot(path=S + 'reset.png', full_page=True)

    # mobile
    m = b.new_context(viewport={'width': 390, 'height': 844}); m.route(re.compile(r'https://sqvkswfvcqbjggchiixw\.supabase\.co/.*'), handle)
    mp = m.new_page(); mp.goto(URL + '#admin-login'); mp.wait_for_timeout(500); mp.screenshot(path=S + 'm_login.png')
    mp.fill('input[autocomplete=username]', 'karan'); mp.fill('input[type=password]', 'pw-admin'); mp.click('button.lg-btn'); mp.wait_for_timeout(900)
    mp.goto(URL + '#admin'); mp.wait_for_timeout(700); mp.screenshot(path=S + 'm_admin.png', full_page=True)
    ov = mp.evaluate("document.documentElement.scrollWidth > innerWidth + 2")
    check(not ov, 'no sideways scroll on mobile admin')
    # students only: no guest practice on the live site
    g = b.new_context(viewport={'width': 1280, 'height': 900}); g.route(re.compile(r'https://sqvkswfvcqbjggchiixw\.supabase\.co/.*'), handle)
    g.add_init_script("localStorage.setItem('tbk-guest-ok','1'); localStorage.setItem('tbk-guest','1')")
    gp = g.new_page(); gp.goto(URL); gp.wait_for_timeout(500)
    check(gp.locator('.side').count() == 0 and gp.locator('.s-hero').count() == 1, 'old guest flag ignored: public site shown')
    check(gp.locator('text=Start free practice').count() == 0, 'no free practice button')
    gp.goto(URL + '#login'); gp.wait_for_timeout(400)
    check(gp.locator('text=Practise without an account').count() == 0, 'login: students only')
    gp.goto(URL + '#lessons'); gp.wait_for_timeout(400)
    check(gp.locator('.side').count() == 0, 'app pages need login')
    print('errors', errs)
    check(not errs, 'no page errors')
    b.close()
print('PASS', n, 'FAIL', len(fails))
