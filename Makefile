.PHONY: help setup dev test lint typecheck check build clean

.DEFAULT_GOAL := help

help: ## Show available Make targets
	@awk 'BEGIN {FS = ":.*##"; printf "\nUsage:\n  make \033[36m<target>\033[0m\n\nTargets:\n"} /^[a-zA-Z_-]+:.*?##/ { printf "  \033[36m%-12s\033[0m %s\n", $$1, $$2 }' $(MAKEFILE_LIST)

setup: ## Install project dependencies
	@if [ -f package-lock.json ]; then npm ci; else npm install; fi

dev: ## Start the Next.js development server
	npm run dev

test: ## Run the test suite (Vitest)
	npm test

lint: ## Run linter checks
	npm run lint

typecheck: ## Run TypeScript type checking
	npm run typecheck

check: lint typecheck test ## Run all quality gates (lint, typecheck, test)

build: ## Build the production application
	npm run build

clean: ## Remove build, coverage, and scratch artifacts
	rm -rf .next out dist coverage .temp
