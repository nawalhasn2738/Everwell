import { attachDatabasePool } from '@vercel/functions';
import { createVercelHandler, createWebRuntime } from '../src/vercel-runtime.js';

// No socket, migration, seed, worker loop or database access at import/build.
export default createVercelHandler({ bootstrap: () => createWebRuntime({ attach: attachDatabasePool }) });
