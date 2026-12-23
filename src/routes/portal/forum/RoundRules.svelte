<div class="p-small">
	<p>Your score is the sum over questions. Each one gives at most 10 and can go negative; the default answer gives exactly 0. Both rules are strictly proper: reporting what you believe maximizes your expected score.</p>
	<h3>Yes or no: quadratic (Brier) score</h3>
	<p class="f">S = 10 (1 − 4 (1 − <i>q</i>)²)</p>
	<p><i>q</i> is the probability you gave to what happened. 50% gives 0, 80% gives 8.4 or −15.6, and 99% gives 10.0 or −29.2.</p>
	<h3>Numbers: log score against a uniform</h3>
	<p class="f">S = 10 log₁₀ (<i>f</i>(<i>x</i>) / <i>f</i>₀(<i>x</i>))</p>
	<p><i>x</i> is the true value, <i>f</i> the density you gave, <i>f</i>₀ the uniform density on the question’s scale (in log <i>x</i> when the scale is logarithmic). Each doubling of <i>f</i>(<i>x</i>) adds 3.0.</p>
	<p><i>f</i> is the curve drawn on the question: a normal with separate left and right widths, truncated to the scale. Its mode is your best guess, with 10% of the mass below your low and 10% above your high, so [low, high] is an 80% confidence interval. It is mixed with 1% uniform, so S ≥ −20. Intervals narrower than 10.5% of the scale are widened to that, so S ≤ 10.</p>
	<p>S is continuous in your answer and in <i>x</i>: nothing jumps at the edge of the interval.</p>
	<p>Only people who answered every question are ranked.</p>
</div>

<style>
	div { max-width: 75ch; }
	p { margin: 0 0 8px; }
	h3 { margin: 14px 0 4px; font-size: 13px; font-weight: 600; text-transform: none; letter-spacing: 0; }
	.f { font-size: 15px; font-variant-numeric: tabular-nums; }
	p:last-child { margin: 0; }
</style>
