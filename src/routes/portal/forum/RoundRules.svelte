<div class="p-small">
	<p>Your total is the sum of <i>S</i> over the questions. <i>S</i> is at most 10, can be negative, and is 0 for the default answer. Both rules are proper: your honest belief maximizes expected <i>S</i>.</p>
	<strong>Yes or no: Brier score</strong>
	<p class="f"><i>S</i> = 10 (1 − 4 (1 − <i>q</i>)²)</p>
	<p><i>q</i> is the probability you gave the outcome. −30 ≤ <i>S</i> ≤ 10.</p>
	<strong>Numbers: log score</strong>
	<p class="f"><i>S</i> = 10 log₁₀ <i>f</i>(<i>x</i>)</p>
	<p><i>x</i> is where the true value falls on the question’s scale, from 0 to 1 (logarithmic for dollars and hours). <i>f</i> is your density at <i>x</i>, with <i>f</i> = 1 the uniform. −20 ≤ <i>S</i> ≤ 10.</p>
	<p>Your low, median and high are the 10th, 50th and 90th percentiles of <i>f</i>, so [low, high] is an 80% confidence interval and the median is as likely to be passed as not. <i>f</i> is the bounded Johnson distribution with those percentiles (J-QPD-B), so it can be lopsided. The median is kept at least 0.05 from each end of the interval, plus a tenth of the distance to the other end. Percentiles and outcomes are held 0.03 inside the ends of the scale. 1% uniform is mixed in.</p>
	<p><i>S</i> is continuous in <i>x</i> and in your answer, so nothing jumps at the edge of the interval. The curve on each question is <i>S</i>, to scale.</p>
</div>

<style>
	div { max-width: 75ch; }
	p { margin: 0 0 8px; }
	strong { display: block; margin: 14px 0 2px; font-weight: 600; }
	.f { margin-bottom: 4px; font-size: 16px; }
	p:last-child { margin: 0; }
</style>
