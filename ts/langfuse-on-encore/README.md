# Langfuse on Encore

[Langfuse](https://github.com/langfuse/langfuse), the open-source LLM observability platform, running on Encore's Cloud SDK. Its Postgres, ClickHouse, Redis and four object storage buckets are declared in its own code, so `encore run` starts the whole stack locally with no Docker Compose, and the same declarations can provision the infrastructure in your own AWS or GCP account.

The code lives in a fork of Langfuse: **[ivancernja/langfuse](https://github.com/ivancernja/langfuse)**, on its `encore` branch. Read about how it was done in [Replacing Langfuse's Docker Compose, Helm, and Terraform with 64 lines of TypeScript](https://encore.dev/blog/langfuse-on-encore).

## Run it

You need the Encore CLI 2.0.6 or later, Node.js with pnpm, and Rust. No Docker.

```bash
git clone -b encore https://github.com/ivancernja/langfuse.git
cd langfuse
./scripts/encore-setup.sh
cp env.encore.example .env
./scripts/encore-migrate.sh
encore run
```

Langfuse is then at http://localhost:4000/web. See the fork's [README](https://github.com/ivancernja/langfuse#langfuse-on-encore) for the demo login, sending a first trace, and which files to look at.
