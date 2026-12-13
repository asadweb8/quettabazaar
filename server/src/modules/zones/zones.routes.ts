import { Router, Request, Response } from 'express';

const router = Router();

export const QUETTA_ZONES = [
  { id: 'qz-jinnah', name: 'Jinnah Road', landmark: 'Serena Chowk & Liaquat Bazaar', baseFeePkr: 150, estMinutes: '20–30 min' },
  { id: 'qz-sat-town', name: 'Satellite Town', landmark: 'Block 1–5 Commercial Market', baseFeePkr: 180, estMinutes: '25–35 min' },
  { id: 'qz-cantt', name: 'Quetta Cantt', landmark: 'Staff College & Garrison Area', baseFeePkr: 160, estMinutes: '20–30 min' },
  { id: 'qz-sariab', name: 'Sariab Road', landmark: 'University of Balochistan & Custom Chowk', baseFeePkr: 190, estMinutes: '30–40 min' },
  { id: 'qz-zarghoon', name: 'Zarghoon Road', landmark: 'Zarghoon Avenue & GPO Chowk', baseFeePkr: 160, estMinutes: '20–30 min' },
  { id: 'qz-alamdar', name: 'Alamdar Road', landmark: 'Alamdar Chowk & Eastern Bypass Link', baseFeePkr: 200, estMinutes: '30–45 min' },
  { id: 'qz-brewery', name: 'Brewery Road', landmark: 'SBK University & Hazara Town Link', baseFeePkr: 190, estMinutes: '30–40 min' },
  { id: 'qz-hanna', name: 'Hanna Valley', landmark: 'Hanna Urak Road & Valley Enclave', baseFeePkr: 240, estMinutes: '35–50 min' }
];

router.get('/', (req: Request, res: Response) => {
  res.json({ success: true, data: QUETTA_ZONES });
});

export default router;
