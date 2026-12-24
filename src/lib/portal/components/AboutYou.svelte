<script lang="ts">
	// About you: name, studies, dietary restrictions and bio, on the Account page and as a step of setting up.
	// All of it is mandatory but allergies and topics; each mandatory field has its own star (required.ts).
	import { createEventDispatcher, onDestroy } from 'svelte';
	import { COURSES, YEARS, optionsWith, picksFrom, settleMajors } from '../courses';
	import { DIETARY, NO_DIET, joinDietary, splitDietary } from '../dietary';
	import { keepDraft, keptDraft } from '../drafts';
	import { featureOn } from '../features';
	import { oneLine, shortDay } from '../format';
	import { seesMeetings } from '../meetings';
	import { BIO, written } from '../profileFields';
	import { db, me, updateProfile } from '../store';
	import { classOf, plainYear, yearGiven } from '../studies';
	import type { Person } from '../model';
	import { TOPIC_LIST, type Topic } from '../topics';
	import Select from './Select.svelte';
	import TopicPill from './TopicPill.svelte';

	/** As a step of setting up: what a bio is for stands above its box, and topics have a step of their own. */
	export let setup = false;
	/** Shows Cancel, for someone changing what they have saved. */
	export let cancel = false;
	/** How much of what is mandatory is filled in, from 0 to 1. Saving it is the last part. */
	export let filled = 0;
	const dispatch = createEventDispatcher<{ saved: void; cancel: void }>();

	$: person = $me!;
	let form: HTMLFormElement;
	let profile = { name: '', year: '', grad: '', bio: '', diet: [] as string[], dietOther: '' };
	let courses: string[] = [];
	let options = optionsWith([]);
	let interests: Topic[] = [];
	function pick(topic: Topic) {
		interests = interests.includes(topic) ? interests.filter(id => id !== topic) : [...interests, topic];
		saved = false;
	}
	// What the portal holds, in the shape of this form.
	function held(of: Person) {
		const { choices, other } = splitDietary(of.dietary);
		return {
			profile: { name: of.name, year: yearGiven(of.year) ? plainYear(of.year) : '', grad: gradValue(of.gradYear ?? Number(classOf(of.year)), of.gradTerm), bio: oneLine(written(of.bio ?? '')), diet: choices, dietOther: other },
			courses: picksFrom(of.course), interests: [...(of.interests ?? [])] as Topic[]
		};
	}
	/** What the form said when it opened or was last saved. Anything else is unsaved, and kept (drafts.ts). */
	let clean = '';
	function fill(from: ReturnType<typeof held>) {
		profile = structuredClone(from.profile);
		courses = [...from.courses];
		options = optionsWith(courses);
		interests = [...from.interests];
	}
	let loaded = '';
	$: was = held(person);
	$: if (loaded !== person.id) {
		loaded = person.id;
		clean = JSON.stringify(was);
		fill(keptDraft('profile', was, { was }));
	}
	$: dirty = JSON.stringify({ profile, courses, interests }) !== clean;
	$: keepDraft('profile', dirty ? { profile, courses, interests } : null, { was });
	/** Cancel: back to what is saved. */
	function revert() {
		clean = JSON.stringify(was);
		fill(was);
		saved = false;
		dispatch('cancel');
	}
	// A year from before there was a list stays among the choices for whoever has it.
	$: years = (YEARS.includes(plainYear(person.year)) || !yearGiven(person.year) ? YEARS : [plainYear(person.year), ...YEARS]).map(year => ({ value: year, label: year }));
	/** None and a restriction can't both be ticked: the last one ticked stays. */
	function eat(choice: string) {
		if (profile.diet.includes(choice)) profile.diet = choice === NO_DIET ? [NO_DIET] : profile.diet.filter(one => one !== NO_DIET);
		saved = false;
	}
	$: filled = [profile.name.trim(), profile.year, courses.length, profile.diet.length, written(profile.bio)].filter(Boolean).length / 6;
	const must = (answered: unknown) => (answered ? 'done' : 'empty');
	let saved = false;
	let timer: ReturnType<typeof setTimeout>;
	onDestroy(() => clearTimeout(timer));
	// The class someone entered with, and beside it the year they finish: the same year unless they say otherwise.
	$: klass = Number(classOf(profile.year));
	// Expected graduation is a year and a month: May, or December for someone finishing at the end of a fall term.
	const gradValue = (year: number, term?: 'December' | null) => (year ? `${year}-${term === 'December' ? 12 : 5}` : '');
	$: GRAD_OPTIONS = klass ? [-2, -1, 0, 1, 2].flatMap(by => [klass + by - 1, klass + by].map((year, i) => ({ value: gradValue(year, i ? null : 'December'), label: i ? `May ${year}` : `December ${year}` }))).slice(1) : [];
	function pickYear() {
		profile.grad = gradValue(Number(classOf(profile.year)));
		saved = false;
	}
	function save() {
		const was = plainYear(person.year);
		const gradYear = klass ? Number(profile.grad.slice(0, 4)) || klass : null;
		const gradTerm = klass && profile.grad.endsWith('-12') ? 'December' as const : null;
		// Sent only when it changed, since what is sent is also written to MAIA People.
		const studies = profile.year !== was || gradYear !== (person.gradYear ?? (Number(classOf(person.year)) || null)) || gradTerm !== (person.gradTerm ?? null) ? { gradYear, gradTerm } : {};
		const course = courses.join() === picksFrom(person.course).join() ? person.course : courses.join(', ');
		profile.bio = oneLine(written(profile.bio));
		updateProfile({ name: profile.name.trim() || person.name, year: profile.year, ...studies, course, bio: profile.bio, ...(setup ? {} : { interests }), dietary: joinDietary(profile.diet, profile.dietOther) });
		// The button itself confirms: it settles into "Saved" for two seconds, then comes back.
		saved = true;
		clean = JSON.stringify({ profile, courses, interests });
		clearTimeout(timer);
		timer = setTimeout(() => (saved = false), 2000);
		dispatch('saved');
	}
	/** Saves what is typed, or turns what is missing red and says no. */
	export function finish(): boolean {
		form.requestSubmit();
		return saved;
	}
</script>

<form class="p-stack" bind:this={form} on:submit|preventDefault={save}>
	<label class="p-field"><span>Name</span><input class="p-input" bind:value={profile.name} on:input={() => (saved = false)} maxlength="80" required /></label>
	<div class="pair">
		<div class="p-field" data-must={must(profile.year)}><span>Degree and class year</span>
			<Select bind:value={profile.year} label="Degree and class year" options={years} on:change={pickYear} />
		</div>
		{#if klass}
			<div class="p-field" data-must={must(profile.grad)}><span>Expected graduation</span>
				<Select bind:value={profile.grad} label="Expected graduation" options={GRAD_OPTIONS} on:change={() => (saved = false)} />
			</div>
		{/if}
		<div class="p-field" class:wide={klass} data-must={must(courses.length)}><span>Course <span class="p-muted">(pick two for a double major)</span></span>
			<Select multiple searchable bind:value={courses} label="Course" {options} on:change={() => { courses = settleMajors(courses); saved = false; }} />
		</div>
	</div>
	{#if courses.length > 1}<p class="p-small p-muted chosen">{courses.map(code => `${code} ${COURSES[code] ?? ''}`).join(', ')}</p>{/if}
	{#if !setup && featureOn($db, 'topics')}
	<div class="p-field" role="group" aria-labelledby="topics">
		<span id="topics">Topics you’re interested in {#if seesMeetings(person)}<span class="p-muted">(we’ll message you the day before a member meeting on one)</span>{/if}</span>
		<div class="topics">{#each TOPIC_LIST as topic (topic)}<TopicPill {topic} on={interests.includes(topic)} on:click={() => pick(topic)} />{/each}</div>
	</div>
	{/if}
	<div class="p-field" role="group" aria-labelledby="diet" data-must={must(profile.diet.length)}>
		<span id="diet">Dietary restrictions</span>
		<div class="diets">
			{#each [NO_DIET, ...DIETARY] as choice}
				<label><input class="p-check" type="checkbox" value={choice} bind:group={profile.diet} on:change={() => eat(choice)} />{choice}</label>
			{/each}
		</div>
	</div>
	<label class="p-field"><span>Allergies or dietary preferences <span class="p-muted">(optional)</span></span><input class="p-input" type="text" bind:value={profile.dietOther} on:input={() => (saved = false)} maxlength="180" /></label>
	<label class="p-field"><span>Bio{#if person.bio && person.bioAt}{' '}<span class="p-muted">(updated {shortDay(person.bioAt)})</span>{/if}</span>
		{#if setup}<small class="p-small p-muted">{BIO}{person.bio ? '. You can keep the bio we have for you or write a new one.' : ''}</small>{/if}
		<textarea class="p-input" rows="4" bind:value={profile.bio} on:keydown={event => event.key === 'Enter' && event.preventDefault()} on:input={() => { profile.bio = profile.bio.replace(/\s*\n\s*/g, ' '); saved = false; }} maxlength="500" placeholder={setup ? '' : BIO} required></textarea></label>
	<div class="save">
		{#if cancel || (dirty && !setup)}<button type="button" class="p-btn" title="Go back to what is saved" on:click={revert}>Cancel</button>{/if}
		<button title={setup ? undefined : 'Save your profile'} class="p-btn primary" class:done={saved} type="submit" disabled={saved}>
			{#if saved}<i class="fa-solid fa-check" aria-hidden="true"></i>Saved{:else if setup}Save{:else}Save changes{/if}
		</button>
	</div>
</form>

<style>
	.pair { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 20px 12px; align-items: end; }
	.pair > * { min-width: 0; }
	.pair > .wide { grid-column: 1 / -1; }
	.topics { display: flex; flex-wrap: wrap; gap: 6px; }
	.diets { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 4px 16px; }
	.diets label { display: inline-flex; align-items: center; gap: 8px; min-height: 32px; font-size: 14px; cursor: pointer; }
	.chosen { margin: -8px 0 0; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
	.save { display: flex; justify-content: flex-end; align-items: center; gap: 12px; }
	.save .p-btn { min-width: 132px; transition: background-color 200ms ease, border-color 200ms ease, opacity 200ms ease; }
	.save .p-btn.done { background: var(--p-ok); border-color: var(--p-ok); opacity: 1; }
	@media (max-width: 640px) { .pair { grid-template-columns: minmax(0, 1fr); } }
</style>
