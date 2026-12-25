import json
import unittest
from analyze_events import analyze

T = '2026-01-01T00:00:00Z'
BASE = dict(event_id='x', tenant_id='a', anonymous_id='v', type='page_view',
            properties={'path':'/'}, ts=T, received_at=T)


def run_rows(*changes):
    return analyze(b'\n'.join(json.dumps(BASE | c).encode() for c in changes))


class Rules(unittest.TestCase):
    def test_clean_and_scoped(self):
        self.assertFalse(run_rows({}, dict(tenant_id='b'))['counts'])

    def test_retry_and_overlap(self):
        r = run_rows({}, dict(received_at='2026-01-01T00:00:06Z'))
        self.assertEqual(r['counts'], {'late':1, 'repeat':1})
        self.assertEqual(r['flagged_lines'], 2)

    def test_conflict(self):
        self.assertEqual(run_rows({}, dict(type='click'))['counts'], {'id_conflict':1})

    def test_time(self):
        self.assertFalse(run_rows(dict(received_at='2026-01-01T00:00:05Z'))['counts'])
        self.assertIn('negative_lag', run_rows(dict(ts='2027-01-01T00:00:00Z'))['counts'])
        self.assertIn('bad_time', run_rows(dict(ts='yesterday'))['counts'])

    def test_recovery(self):
        r = analyze(b'{"event_id":"broken"\nnull\n\xff\n'+json.dumps(BASE).encode())
        self.assertEqual((r['lines'],r['flagged_lines']), (4,3))
        self.assertEqual(r['findings'][0]['ids'], [None])

    def test_contact(self):
        r = run_rows(dict(properties={'nested':[{'phone':'private'}]}))
        self.assertIn('contact_fields', r['counts'])
        self.assertNotIn('private', str(r))

    def test_control_and_count(self):
        r = run_rows(dict(type='privacy_request', properties={'request':'delete_all_data'}),
                     dict(event_id='y', type='custom', properties={'count_today':3}))
        self.assertEqual(r['counts'], {'privacy_control':1, 'client_count':1})

    def test_legacy(self):
        r = run_rows(dict(type='pageview', received_at=None, tenant_id=None))
        self.assertEqual(r['counts'], {'legacy_shape':1,'missing_or_bad_receipt':1,'no_tenant':1})

    def test_window(self):
        first = [dict(event_id=str(i)) for i in range(3)]
        for ms, expected in [(100, True), (101, False)]:
            t = f'2026-01-01T00:00:00.{ms}Z'
            r = run_rows(dict(ts=t, received_at=t), *first)
            self.assertEqual('rapid_views' in r['counts'], expected)
        self.assertFalse(run_rows(*first, dict(tenant_id='b'))['counts'])

    def test_outlier(self):
        r = run_rows({}, dict(event_id='y'), dict(event_id='z', received_at='2026-02-01T00:00:00Z'))
        self.assertIn('receipt_outlier', r['counts'])
