"""소개 영상의 배경음악을 이 PC 에서 만든다 — ACE-Step 1.5 (코드·가중치 모두 MIT).

    cd ~/.cache/ace-step
    .venv/Scripts/python <repo>/video/capture/make-music.py <out_dir>

GTX 1660 SUPER(6GB) 기준: 언어 모델 없이 DiT(turbo)만, INT8 양자화와 CPU 오프로드.
씨앗(seed)을 고정해 같은 곡을 다시 만들 수 있다. 여러 번 만들어 측정으로 고른다.
"""
import os
import sys
import time

ROOT = os.getcwd()  # ace-step 저장소 뿌리에서 돌린다
sys.path.insert(0, ROOT)

import torch  # noqa: E402
import acestep.core.generation.handler.init_service_orchestrator as _orchestrator  # noqa: E402
import acestep.core.generation.handler.memory_utils as _memory_utils  # noqa: E402  (VAE 자료형)


class _Float32ForPreAmpere:
    """ACE-Step 은 Ampere 이전 GPU(GTX 16xx)에 float16 을 고정해 쓰는데, 이 카드에서는 계산이 넘쳐
    NaN 이 된다(라이브러리 힌트: "set ACESTEP_DTYPE=float32" — 그러나 그 변수는 읽히지 않는다).
    자료형을 고르는 그 모듈 안에서만 float16 을 float32 로 바꿔 보인다. 라이브러리 파일은 고치지 않는다."""

    def __getattr__(self, name):
        return torch.float32 if name == "float16" else getattr(torch, name)


if torch.cuda.is_available() and torch.cuda.get_device_capability(0)[0] < 8:
    # 음악 모델(DiT)의 자료형과 VAE(잠재값 → 소리)의 자료형을 고르는 두 곳. VAE 가 float16 이면 소리가 NaN 이 되어 무음으로 저장된다.
    _orchestrator.torch = _Float32ForPreAmpere()
    _memory_utils.torch = _Float32ForPreAmpere()

from acestep.handler import AceStepHandler  # noqa: E402
from acestep.inference import GenerationConfig, GenerationParams, generate_music  # noqa: E402

OUT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else "output/convertors")
SEEDS = [int(s) for s in (sys.argv[2].split(",") if len(sys.argv) > 2 else ["1207", "2026", "540"])]

CAPTION = (
    "bright, light corporate pop instrumental for a software product demo. "
    "clean electric piano chords, plucked acoustic guitar, soft claps, light kick and shaker, warm round bass. "
    "optimistic, simple, uncluttered, steady groove, no vocals, gentle build, tidy ending on the tonic"
)

os.makedirs(OUT, exist_ok=True)
dit = AceStepHandler()
t0 = time.time()
status, ok = dit.initialize_service(
    project_root=ROOT,
    config_path="acestep-v15-turbo",
    device="cuda",
    offload_to_cpu=True,
    offload_dit_to_cpu=True,
    quantization="int8_weight_only",
    compile_model=False,
)
print(f"init {ok} {time.time() - t0:.0f}s {status}", flush=True)
if not ok:
    sys.exit(1)

for seed in SEEDS:
    params = GenerationParams(
        task_type="text2music",
        thinking=False,
        use_cot_caption=False,
        use_cot_lyrics=False,
        caption=CAPTION,
        lyrics="[Instrumental]",
        instrumental=True,
        bpm=120,
        keyscale="C major",
        timesignature="4",
        duration=36,
        inference_steps=8,
        seed=seed,
    )
    config = GenerationConfig(batch_size=1, audio_format="wav", use_random_seed=False, seeds=[seed])
    t0 = time.time()
    result = generate_music(dit, None, params=params, config=config, save_dir=OUT)
    if result.success:
        for audio in result.audios:
            print(f"seed {seed} ok {time.time() - t0:.0f}s -> {audio.get('path')}", flush=True)
    else:
        print(f"seed {seed} failed: {result.error}", flush=True)
