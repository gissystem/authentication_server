import { Router } from 'express';
import { loginWithCredential } from '../controllers/authController.js';
import { addServer, deleteServer, listServers, updateServer } from '../controllers/serversController.js';
import { requireSuperAdmin } from '../middleware/superAdmin.js';

const router = Router();

router.post('/login', loginWithCredential);

// SuperAdmin portal: the list of schools (name + backend URL).
router.get('/servers', requireSuperAdmin, listServers);
router.post('/servers', requireSuperAdmin, addServer);
router.put('/servers', requireSuperAdmin, updateServer);
router.delete('/servers', requireSuperAdmin, deleteServer);

export default router;
