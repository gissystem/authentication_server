import { Router } from 'express';
import { extractCredentialsFromBody, requireBackend, requireWebhookSecret } from '../middleware/auth.js';
import {
  receiveCredentialWebhook,
  receiveCredentialBulkWebhook,
} from '../controllers/webhookController.js';
import { importCredentials, rollbackImport, takenUserIds } from '../controllers/importController.js';
import { checkLogins, deleteLogins, updateLogins } from '../controllers/loginsController.js';

const router = Router();

// Bulk upsert (registered before '/' — both are POST but on distinct paths).
router.post('/bulk', receiveCredentialBulkWebhook);

// Insert-only, transactional bulk import + its rollback.
router.post('/import', requireWebhookSecret(), importCredentials);
router.post('/import/rollback', requireWebhookSecret(), rollbackImport);
router.post('/import/taken', requireBackend, takenUserIds);

// Keep existing logins in step with the School Backend.
router.post('/logins/check', requireBackend, checkLogins);
router.post('/logins/update', requireBackend, updateLogins);
router.post('/logins/delete', requireBackend, deleteLogins);

router.post('/', extractCredentialsFromBody(), receiveCredentialWebhook);

export default router;
