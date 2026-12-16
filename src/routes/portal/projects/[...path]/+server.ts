// Projects are called Teams now; old links, such as those in Slack reminders, land on the same page there.
import { redirect } from '@sveltejs/kit';

export const GET = ({ params, url }) => redirect(308, `/portal/teams/${params.path ? `${params.path.replace(/\/$/, '')}/` : ''}${url.search}`);
