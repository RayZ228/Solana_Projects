// Generates target/idl/spark.json (Anchor 0.30 IDL spec) without `anchor idl build`
// (which needs a host build that is painful on Windows without admin rights).
// Discriminators: sha256("global:<ix>")[0..8], sha256("account:<Name>")[0..8], sha256("event:<Name>")[0..8].
// Also copies the IDL into the frontend (app/src/idl/spark.json).
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const libRs = fs.readFileSync(path.join(root, 'programs/spark/src/lib.rs'), 'utf8');
const address = libRs.match(/declare_id!\("(\w+)"\)/)[1];

const disc = (s) => [...crypto.createHash('sha256').update(s).digest().subarray(0, 8)];
const SYSTEM = '11111111111111111111111111111111';
const f = (name, type) => ({ name, type });

const ix = (name, accounts, args = []) => ({ name, discriminator: disc(`global:${name}`), accounts, args });
const acc = (name, opts = {}) => ({ name, ...opts });

const creatorOnly = [acc('campaign', { writable: true }), acc('creator', { writable: true, signer: true })];
const backerAction = [
  acc('campaign', { writable: true }),
  acc('contribution', { writable: true }),
  acc('donor', { writable: true, signer: true }),
];
const adminOnly = [acc('treasury', { writable: true }), acc('admin', { signer: true })];

const instructions = [
  ix(
    'init_treasury',
    [acc('treasury', { writable: true }), acc('admin', { writable: true, signer: true }), acc('system_program', { address: SYSTEM })],
    [f('fee_bps', 'u16')],
  ),
  ix('update_treasury', adminOnly, [f('fee_bps', 'u16'), f('paused', 'bool')]),
  ix(
    'withdraw_fees',
    [acc('treasury', { writable: true }), acc('admin', { signer: true }), acc('recipient', { writable: true })],
    [f('amount', 'u64')],
  ),
  ix('transfer_admin', adminOnly, [f('new_admin', 'pubkey')]),
  ix(
    'create_campaign',
    [acc('campaign', { writable: true }), acc('creator', { writable: true, signer: true }), acc('system_program', { address: SYSTEM })],
    [f('id', 'u64'), f('title', 'string'), f('description', 'string'), f('image_url', 'string'), f('category', 'u8'), f('goal', 'u64'), f('deadline', 'i64')],
  ),
  ix(
    'donate',
    [
      acc('campaign', { writable: true }),
      acc('contribution', { writable: true }),
      acc('donor', { writable: true, signer: true }),
      acc('system_program', { address: SYSTEM }),
    ],
    [f('amount', 'u64'), f('message', 'string')],
  ),
  ix('withdraw', [
    acc('campaign', { writable: true }),
    acc('treasury', { writable: true }),
    acc('creator', { writable: true, signer: true }),
  ]),
  ix('submit_milestone_proof', creatorOnly, [f('summary', 'string'), f('proof_url', 'string')]),
  ix('vote_milestone', backerAction, [f('approve', 'bool')]),
  ix('freeze_campaign', backerAction),
  ix('cancel_campaign', creatorOnly),
  ix('post_update', creatorOnly, [f('content', 'string')]),
  ix('refund', backerAction),
  ix('close_campaign', creatorOnly),
];

const structs = {
  Treasury: [
    f('admin', 'pubkey'),
    f('fee_bps', 'u16'),
    f('total_collected', 'u64'),
    f('total_withdrawn', 'u64'),
    f('available_fees', 'u64'),
    f('payouts_count', 'u32'),
    f('paused', 'bool'),
    f('bump', 'u8'),
  ],
  Campaign: [
    f('creator', 'pubkey'),
    f('id', 'u64'),
    f('title', 'string'),
    f('description', 'string'),
    f('image_url', 'string'),
    f('category', 'u8'),
    f('goal', 'u64'),
    f('raised', 'u64'),
    f('withdrawn', 'u64'),
    f('refunded', 'u64'),
    f('donors_count', 'u32'),
    f('refunded_donors', 'u32'),
    f('updates_count', 'u32'),
    f('created_at', 'i64'),
    f('deadline', 'i64'),
    f('cancelled', 'bool'),
    f('frozen', 'bool'),
    f('tranche1_bps', 'u16'),
    f('tranche2_bps', 'u16'),
    f('tranche3_bps', 'u16'),
    f('current_milestone', 'u8'),
    f('milestone_state', 'u8'),
    f('review_window', 'i64'),
    f('review_ends_at', 'i64'),
    f('milestone_deadline', 'i64'),
    f('approve_votes', 'u64'),
    f('veto_votes', 'u64'),
    f('proof_summary', 'string'),
    f('proof_url', 'string'),
    f('bump', 'u8'),
  ],
  Contribution: [
    f('campaign', 'pubkey'),
    f('donor', 'pubkey'),
    f('amount', 'u64'),
    f('donations_count', 'u32'),
    f('first_at', 'i64'),
    f('last_at', 'i64'),
    f('last_voted_milestone', 'u8'),
    f('bump', 'u8'),
  ],
  TreasuryUpdated: [f('treasury', 'pubkey'), f('admin', 'pubkey'), f('fee_bps', 'u16'), f('paused', 'bool'), f('timestamp', 'i64')],
  FeeCollected: [
    f('campaign', 'pubkey'),
    f('treasury', 'pubkey'),
    f('milestone', 'u8'),
    f('gross_amount', 'u64'),
    f('fee_amount', 'u64'),
    f('creator_payout', 'u64'),
    f('fee_bps', 'u16'),
    f('timestamp', 'i64'),
  ],
  FeeWithdrawn: [f('treasury', 'pubkey'), f('admin', 'pubkey'), f('recipient', 'pubkey'), f('amount', 'u64'), f('timestamp', 'i64')],
  AdminTransferred: [f('treasury', 'pubkey'), f('previous_admin', 'pubkey'), f('new_admin', 'pubkey'), f('timestamp', 'i64')],
  CampaignCreated: [
    f('campaign', 'pubkey'),
    f('creator', 'pubkey'),
    f('goal', 'u64'),
    f('deadline', 'i64'),
    f('tranche1_bps', 'u16'),
    f('tranche2_bps', 'u16'),
    f('tranche3_bps', 'u16'),
    f('timestamp', 'i64'),
  ],
  DonationMade: [
    f('campaign', 'pubkey'),
    f('donor', 'pubkey'),
    f('amount', 'u64'),
    f('total_raised', 'u64'),
    f('message', 'string'),
    f('timestamp', 'i64'),
  ],
  FundsWithdrawn: [
    f('campaign', 'pubkey'),
    f('creator', 'pubkey'),
    f('milestone', 'u8'),
    f('amount', 'u64'),
    f('fee', 'u64'),
    f('timestamp', 'i64'),
  ],
  MilestoneProofSubmitted: [
    f('campaign', 'pubkey'),
    f('milestone', 'u8'),
    f('summary', 'string'),
    f('proof_url', 'string'),
    f('review_ends_at', 'i64'),
    f('timestamp', 'i64'),
  ],
  MilestoneVoted: [
    f('campaign', 'pubkey'),
    f('donor', 'pubkey'),
    f('milestone', 'u8'),
    f('approve', 'bool'),
    f('weight', 'u64'),
    f('approve_votes', 'u64'),
    f('veto_votes', 'u64'),
    f('timestamp', 'i64'),
  ],
  CampaignFrozen: [
    f('campaign', 'pubkey'),
    f('milestone', 'u8'),
    f('veto_votes', 'u64'),
    f('raised', 'u64'),
    f('timestamp', 'i64'),
  ],
  CampaignCancelled: [f('campaign', 'pubkey'), f('timestamp', 'i64')],
  CampaignUpdatePosted: [f('campaign', 'pubkey'), f('index', 'u32'), f('content', 'string'), f('timestamp', 'i64')],
  RefundIssued: [f('campaign', 'pubkey'), f('donor', 'pubkey'), f('amount', 'u64'), f('timestamp', 'i64')],
};

const accountNames = ['Treasury', 'Campaign', 'Contribution'];
const eventNames = [
  'TreasuryUpdated',
  'FeeCollected',
  'FeeWithdrawn',
  'AdminTransferred',
  'CampaignCreated',
  'DonationMade',
  'FundsWithdrawn',
  'MilestoneProofSubmitted',
  'MilestoneVoted',
  'CampaignFrozen',
  'CampaignCancelled',
  'CampaignUpdatePosted',
  'RefundIssued',
];

// Errors are parsed straight from the #[error_code] enum so they never drift.
const errBlock = libRs.slice(libRs.indexOf('pub enum SparkError'));
const errors = [...errBlock.matchAll(/#\[msg\("([^"]+)"\)\]\s*(\w+),/g)].map((m, i) => ({ code: 6000 + i, name: m[2], msg: m[1] }));

const idl = {
  address,
  metadata: { name: 'spark', version: '0.3.0', spec: '0.1.0', description: 'Spark - anti-scam milestone crowdfunding & protocol treasury on Solana' },
  instructions,
  accounts: accountNames.map((name) => ({ name, discriminator: disc(`account:${name}`) })),
  events: eventNames.map((name) => ({ name, discriminator: disc(`event:${name}`) })),
  errors,
  types: Object.entries(structs).map(([name, fields]) => ({ name, type: { kind: 'struct', fields } })),
};

const json = JSON.stringify(idl, null, 2);
for (const out of [path.join(root, 'target/idl/spark.json'), path.join(root, 'app/src/idl/spark.json')]) {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, json);
  console.log('IDL written to', out);
}
console.log('program id:', address, '| errors:', errors.length);
