// What exec turn on and off for the whole portal from Admin > Features, kept in portal.features. One with no row is off.
// A page asks `featureOn`. A new one is a line here.
import type { Database, FeatureId } from './model.ts';

export const FEATURES: Record<FeatureId, { name: string; about: string }> = {
	topics: {
		name: 'Topics you’re interested in',
		about: 'While this is on, everyone picks theirs the next time they open the portal, and Atlas tells only the people who picked a member meeting’s topic about it.'
	}
};

export const featureOn = (d: Partial<Pick<Database, 'features'>>, id: FeatureId): boolean => !!d.features?.some(one => one.id === id && one.on);
