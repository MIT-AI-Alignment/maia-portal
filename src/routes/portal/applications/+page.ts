// AISF application review moved to the AISF tab of Applications.
import { redirect } from '@sveltejs/kit';

export const load = () => redirect(307, '/portal/membership/?tab=aisf');
