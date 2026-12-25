.PHONY: dev-web dev-demo preview-web build-web build-demo lint-web test-web format format-check validate-frontend validate

dev-web:
	bun run dev

dev-demo:
	bun run dev:demo

preview-web:
	bun run preview

build-web:
	bun run build
	bun run check:build

build-demo:
	bun run build:demo
	bun run check:build --demo

lint-web:
	bun run lint

test-web:
	bun --conditions=browser --conditions=development test --isolate ./src ./tools

format:
	bun run oxfmt .

format-check:
	bun run oxfmt --check .

validate-frontend: format-check lint-web test-web build-web

# Both builds write dist. Leave the production UI in place after validation.
validate: format-check lint-web test-web
	$(MAKE) build-demo
	$(MAKE) build-web

# Keep the daemon and SDK generator in core. Always use this web checkout.
CORE_DIR ?= ../oore
.PHONY: dev preview-sdk check-web-preview dev-web-preview web-status
dev preview-sdk check-web-preview dev-web-preview web-status:
	$(MAKE) -C "$(CORE_DIR)" $@ WEB_DIR="$(CURDIR)"
