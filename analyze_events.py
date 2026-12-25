"""Offline evidence collector. Only use with synthetic data. Python 3.11+."""
import argparse
import hashlib
import json
import re
from collections import Counter, defaultdict, deque
from datetime import datetime, timezone
from statistics import median

CONTACT = re.compile(r'email|phone|mobile', re.I)
ID = re.compile(r'"event_id"\s*:\s*"([\w-]+)"')


def timestamp(value):
    if isinstance(value, str):
        try:
            dt = datetime.fromisoformat(value)
            if dt.tzinfo:
                return dt.astimezone(timezone.utc)
        except (ValueError, OverflowError):
            pass
    return None


def contact_keys(obj):
    if isinstance(obj, dict):
        for key, value in obj.items():
            if CONTACT.search(key):
                yield key
            yield from contact_keys(value)
    elif isinstance(obj, list):
        for value in obj:
            yield from contact_keys(value)


def valid(value):
    return isinstance(value, str) and bool(value.strip())


def reject(token):
    raise ValueError(token)


def analyze(raw):
    lines = raw.splitlines()
    rows, findings, seen = {}, [], {}
    views = defaultdict(list)
    receipts = []

    def flag(rule, indices, **evidence):
        findings.append(dict(rule=rule, lines=indices,
                             ids=[rows.get(i, {}).get('event_id') for i in indices],
                             evidence=evidence))

    for i, line in enumerate(lines, 1):
        try:
            e = json.loads(line.decode(), parse_constant=reject)
        except ValueError:
            hint = ID.search(line.decode(errors='replace'))
            flag('malformed', [i], untrusted_hint=hint[1] if hint else None)
            continue
        if not isinstance(e, dict):
            flag('non_object', [i])
            continue
        rows[i] = e
        tenant, eid, anon = (e.get(k) for k in ('tenant_id', 'event_id', 'anonymous_id'))
        kind, props = e.get('type'), e.get('properties')
        if not isinstance(props, dict):
            flag('bad_properties', [i])
            props = {}
        contacts = sorted(set(contact_keys(props)))
        if contacts:
            flag('contact_fields', [i], keys=contacts)
        if not valid(tenant):
            flag('no_tenant', [i])
        if not valid(eid):
            flag('no_id', [i])
        if not valid(anon) and not valid(e.get('user_id')):
            flag('no_subject', [i])
        if kind == 'privacy_request':
            flag('privacy_control', [i], deletion=props.get('request') == 'delete_all_data')
        if kind == 'pageview':
            flag('legacy_shape', [i], aliases=sorted({'page_path','ref'} & props.keys()),
                 timestamp_alias='timestamp' in e)
        elif kind not in ('page_view','click','custom','form_submit','identify','privacy_request'):
            flag('unknown_type', [i])
        if 'count_today' in props:
            flag('client_count', [i], claimed=props['count_today'])
        ts = timestamp(e.get('ts', e.get('timestamp')))
        receipt = timestamp(e.get('received_at'))
        if not receipt:
            flag('missing_or_bad_receipt', [i])
        else:
            receipts.append((i, receipt.timestamp()))
        if not ts:
            flag('bad_time', [i])
        elif receipt:
            lag = (receipt - ts).total_seconds()
            if lag < 0 or lag > 5:
                flag('negative_lag' if lag < 0 else 'late', [i], seconds=lag)
        if not (valid(tenant) and valid(eid)):
            continue
        key = tenant, eid
        if key in seen:
            j = seen[key]
            def content(row):
                return {k:v for k,v in row.items() if k != 'received_at'}
            flag('repeat' if content(rows[j]) == content(e) else 'id_conflict',
                 [j, i], receipts=[rows[j].get('received_at'), e.get('received_at')])
            continue
        seen[key] = i
        if kind == 'page_view' and ts and valid(anon):
            views[tenant, anon].append((ts, i))

    if receipts:
        center = median(t for _, t in receipts)
        for i, t in receipts:
            if abs(t - center) > 86400:
                flag('receipt_outlier', [i], seconds_from_median=round(t-center, 3))

    for group in views.values():
        window = deque()
        for ts, i in sorted(group):
            while window and (ts-window[0][0]).total_seconds() > .1:
                window.popleft()
            window.append((ts, i))
            if len(window) >= 4:
                indices = [j for _, j in window]
                flag('rapid_views', indices,
                     span_ms=round((ts-window[0][0]).total_seconds()*1000, 3),
                     distinct_paths=len({str(rows[j]['properties'].get('path'))
                                         for j in indices}))
                window.clear()
    return dict(sha256=hashlib.sha256(raw).hexdigest(), lines=len(lines),
                flagged_lines=len({i for f in findings for i in f['lines']}),
                counts=dict(Counter(f['rule'] for f in findings)), findings=findings)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('path', type=argparse.FileType('rb'))
    print(json.dumps(analyze(parser.parse_args().path.read()), indent=2))
