"""Motion-compensated interpolation for mpv's progressive SDR video frames."""
from fractions import Fraction

import vapoursynth as vs

core = vs.core
core.num_threads = 6
core.max_cache_size = 256

fps = Fraction(container_fps).limit_denominator(1001)
source = core.std.AssumeFPS(video_in, fpsnum=fps.numerator, fpsden=fps.denominator)
pyramid = core.mv.Super(source, pel=1, sharp=1, chroma=False)
backward = core.mv.Analyse(
    pyramid, isb=True, blksize=16, overlap=4, search=2, searchparam=2, chroma=False
)
forward = core.mv.Analyse(
    pyramid, isb=False, blksize=16, overlap=4, search=2, searchparam=2, chroma=False
)
# Repeat a source frame at scene cuts, where the motion vectors are unreliable.
output = core.mv.FlowFPS(
    source, pyramid, backward, forward, num=60, den=1, mask=2, blend=False
)
# mpv's VapourSynth bridge reads the duration of each output frame.
core.std.AssumeFPS(output, fpsnum=60, fpsden=1).set_output()
