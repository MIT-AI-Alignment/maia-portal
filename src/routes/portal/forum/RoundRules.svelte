<div class="p-small">
	<p>Your total is the sum of <i>S</i> over the questions. <i>S</i> is at most 10, can be negative, and is 0 for the default answer. Both rules are proper: your honest belief maximizes expected <i>S</i>.</p>
	<strong>Yes or no: Brier score</strong>
	<p class="f"><i>S</i> = 10 (1 − 4 (1 − <i>q</i>)²)</p>
	<p><i>q</i> is the probability you gave the outcome. −30 ≤ <i>S</i> ≤ 10.</p>
	<strong>Numbers: log score</strong>
	<p class="f"><i>S</i> = 10 log₁₀ <i>f</i>(<i>x</i>)</p>
	<p><i>x</i> is where the true value falls on the question’s scale, from 0 to 1 (logarithmic for dollars and hours). <i>f</i> is your density at <i>x</i>, the curve drawn on the question. The uniform has <i>f</i> = 1, the dashed line. −20 ≤ <i>S</i> ≤ 10.</p>
	<p><i>f</i> is a two-piece normal truncated to the scale. Its mode is your best guess, with 10% of its mass below your low and 10% above your high, so [low, high] is an 80% confidence interval. A side is flat if its end is within 0.1 of the edge. Intervals narrower than 0.105 are widened to that, and 1% uniform is mixed in.</p>
	<p><i>S</i> is continuous in <i>x</i> and in your answer, so nothing jumps at the edge of the interval.</p>
</div>

<style>
	div { max-width: 75ch; }
	p { margin: 0 0 8px; }
	strong { display: block; margin: 14px 0 2px; font-weight: 600; }
	.f { margin-bottom: 4px; font-size: 16px; }
	p:last-child { margin: 0; }
</style>
