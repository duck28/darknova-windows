use openkraken_lib::git::{advanced, branches, conflicts, diff, log, patches, rebase, runner, status, undo};
use openkraken_lib::models::{GitFlowConfig, RebaseStep};
use std::path::PathBuf;
use tempfile::TempDir;

async fn setup_repo() -> (TempDir, String) {
    let dir = TempDir::new().unwrap();
    let path = dir.path().to_string_lossy().to_string();
    runner::init_repo(&path, Some("main")).await.unwrap();
    runner::run_git(&path, &["config", "user.name", "Test User"], None)
        .await
        .unwrap();
    runner::run_git(&path, &["config", "user.email", "test@openkraken.org"], None)
        .await
        .unwrap();
    (dir, path)
}

#[tokio::test]
async fn test_core_git_lifecycle_status_diff_hunk_stash_undo() {
    let (_dir, repo) = setup_repo().await;

    // Initial commit
    std::fs::write(PathBuf::from(&repo).join("app.txt"), "line1\nline2\nline3\nline4\n").unwrap();
    diff::stage_files(&repo, &["app.txt".to_string()])
        .await
        .unwrap();
    branches::commit_changes(&repo, "init commit", "", false, false, None)
        .await
        .unwrap();

    // Modify file with 2 separate changes and check hunk/line staging
    std::fs::write(
        PathBuf::from(&repo).join("app.txt"),
        "line1-edited\nline2\nline3\nline4\nline5-added\n",
    )
    .unwrap();

    let st = status::get_repo_status(&repo).await.unwrap();
    assert_eq!(st.head_branch.as_deref(), Some("main"));
    assert_eq!(st.unstaged.len(), 1);

    let d = diff::get_file_diff(&repo, "app.txt", "unstaged", None)
        .await
        .unwrap();
    assert!(!d.is_binary);
    assert!(!d.hunks.is_empty());

    // Stage only hunk 0
    diff::apply_hunk_action(&repo, "app.txt", 0, "stage", None)
        .await
        .unwrap();
    let st2 = status::get_repo_status(&repo).await.unwrap();
    assert_eq!(st2.staged.len(), 1);

    // Commit + Undo/Redo test
    let pre = undo::UndoManager::capture_head(&repo).await.unwrap();
    branches::commit_changes(&repo, "second commit", "details", false, false, None)
        .await
        .unwrap();
    let post = undo::UndoManager::capture_head(&repo).await.unwrap();

    let mgr = undo::UndoManager::new();
    mgr.record(
        &repo,
        undo::UndoSnapshot {
            label: "Commit".to_string(),
            pre_ref: pre.0,
            pre_sha: pre.1.clone(),
            post_ref: post.0,
            post_sha: post.1.clone(),
        },
    );
    assert!(mgr.info(&repo).can_undo);
    mgr.undo(&repo).await.unwrap();
    let after_undo = undo::UndoManager::capture_head(&repo).await.unwrap();
    assert_eq!(after_undo.1, pre.1);

    mgr.redo(&repo).await.unwrap();
    let after_redo = undo::UndoManager::capture_head(&repo).await.unwrap();
    assert_eq!(after_redo.1, post.1);

    // Log graph check
    let commits = log::get_commit_graph(&repo, 50, 0, None, None)
        .await
        .unwrap();
    assert_eq!(commits.len(), 2);
    assert_eq!(commits[0].subject, "second commit");

    // Stash create & pop
    std::fs::write(PathBuf::from(&repo).join("temp.txt"), "wip").unwrap();
    branches::create_stash(&repo, Some("wip stash"), true, None)
        .await
        .unwrap();
    let stashes = branches::list_stashes(&repo).await.unwrap();
    assert_eq!(stashes.len(), 1);
    branches::pop_stash(&repo, 0).await.unwrap();
    assert!(PathBuf::from(&repo).join("temp.txt").exists());
}

#[tokio::test]
async fn test_three_way_conflict_parsing_and_resolution() {
    let (_dir, repo) = setup_repo().await;

    std::fs::write(PathBuf::from(&repo).join("conflict.txt"), "base line\n").unwrap();
    diff::stage_files(&repo, &[]).await.unwrap();
    branches::commit_changes(&repo, "base", "", false, false, None)
        .await
        .unwrap();

    branches::create_branch(&repo, "feature", None, true)
        .await
        .unwrap();
    std::fs::write(PathBuf::from(&repo).join("conflict.txt"), "feature line\n").unwrap();
    diff::stage_files(&repo, &[]).await.unwrap();
    branches::commit_changes(&repo, "feat change", "", false, false, None)
        .await
        .unwrap();

    branches::checkout_target(&repo, "main").await.unwrap();
    std::fs::write(PathBuf::from(&repo).join("conflict.txt"), "main line\n").unwrap();
    diff::stage_files(&repo, &[]).await.unwrap();
    branches::commit_changes(&repo, "main change", "", false, false, None)
        .await
        .unwrap();

    let merge_msg = branches::merge_branch(&repo, "feature", "default", None)
        .await
        .unwrap();
    assert!(merge_msg.contains("CONFLICT"));

    let st = status::get_repo_status(&repo).await.unwrap();
    assert_eq!(st.operation.kind, "merge");
    assert_eq!(st.conflicted.len(), 1);

    let cdata = conflicts::get_conflict_file(&repo, "conflict.txt")
        .await
        .unwrap();
    assert_eq!(cdata.blocks.len(), 1);
    assert_eq!(cdata.blocks[0].ours_lines, vec!["main line"]);
    assert_eq!(cdata.blocks[0].theirs_lines, vec!["feature line"]);

    conflicts::resolve_conflict_file(&repo, "conflict.txt", "main line\nfeature line\n")
        .await
        .unwrap();
    conflicts::continue_repo_operation(&repo, "merge")
        .await
        .unwrap();

    let st_after = status::get_repo_status(&repo).await.unwrap();
    assert_eq!(st_after.operation.kind, "none");
    assert!(st_after.conflicted.is_empty());
}

#[tokio::test]
async fn test_worktree_gitflow_and_patches() {
    let (_dir, repo) = setup_repo().await;

    std::fs::write(PathBuf::from(&repo).join("README.md"), "# Demo\n").unwrap();
    diff::stage_files(&repo, &[]).await.unwrap();
    branches::commit_changes(&repo, "initial", "", false, false, None)
        .await
        .unwrap();

    // GitFlow init + feature start/finish
    let cfg = advanced::init_gitflow(
        &repo,
        &GitFlowConfig {
            initialized: true,
            master_branch: "main".to_string(),
            develop_branch: "develop".to_string(),
            feature_prefix: "feature/".to_string(),
            release_prefix: "release/".to_string(),
            hotfix_prefix: "hotfix/".to_string(),
            version_tag_prefix: "v".to_string(),
        },
        None,
    )
    .await
    .unwrap();
    assert!(cfg.initialized);

    let feat_branch = advanced::gitflow_start(&repo, "feature", "login")
        .await
        .unwrap();
    assert_eq!(feat_branch, "feature/login");
    std::fs::write(PathBuf::from(&repo).join("auth.txt"), "ok\n").unwrap();
    diff::stage_files(&repo, &[]).await.unwrap();
    branches::commit_changes(&repo, "add auth", "", false, false, None)
        .await
        .unwrap();
    advanced::gitflow_finish(&repo, "feature", "login", None)
        .await
        .unwrap();
    assert!(PathBuf::from(&repo).join("auth.txt").exists());

    // Worktree add / list / remove
    let wt_dir = TempDir::new().unwrap();
    let wt_path = wt_dir.path().join("wt1");
    advanced::add_worktree(
        &repo,
        &wt_path.to_string_lossy(),
        "wt-branch",
        true,
    )
    .await
    .unwrap();
    let wts = advanced::list_worktrees(&repo).await.unwrap();
    assert_eq!(wts.len(), 2);
    advanced::remove_worktree(&repo, &wt_path.to_string_lossy(), true)
        .await
        .unwrap();

    // Patch create & apply
    std::fs::write(PathBuf::from(&repo).join("README.md"), "# Updated Demo\n").unwrap();
    let patch = patches::create_patch(&repo, "unstaged", None)
        .await
        .unwrap();
    assert!(patch.file_count >= 1);
    diff::discard_files(&repo, &["README.md".to_string()])
        .await
        .unwrap();
    patches::apply_patch(&repo, &patch.content, true)
        .await
        .unwrap();
    let content = std::fs::read_to_string(PathBuf::from(&repo).join("README.md")).unwrap();
    assert!(content.contains("Updated Demo"));
}

#[tokio::test]
async fn test_interactive_rebase_cli_helper_and_todo() {
    let (_dir, repo) = setup_repo().await;

    std::fs::write(PathBuf::from(&repo).join("f.txt"), "0\n").unwrap();
    diff::stage_files(&repo, &[]).await.unwrap();
    branches::commit_changes(&repo, "base", "", false, false, None)
        .await
        .unwrap();
    let base_sha = undo::UndoManager::capture_head(&repo).await.unwrap().1;

    std::fs::write(PathBuf::from(&repo).join("f.txt"), "0\n1\n").unwrap();
    diff::stage_files(&repo, &[]).await.unwrap();
    branches::commit_changes(&repo, "first", "", false, false, None)
        .await
        .unwrap();

    std::fs::write(PathBuf::from(&repo).join("f.txt"), "0\n1\n2\n").unwrap();
    diff::stage_files(&repo, &[]).await.unwrap();
    branches::commit_changes(&repo, "second", "", false, false, None)
        .await
        .unwrap();

    let items = rebase::get_interactive_rebase_commits(&repo, &base_sha)
        .await
        .unwrap();
    assert_eq!(items.len(), 2);
    assert_eq!(items[0].subject, "first");
    assert_eq!(items[1].subject, "second");

    // Verify CLI helper functions
    let tmp = TempDir::new().unwrap();
    let src = tmp.path().join("src.txt");
    let dst = tmp.path().join("dst.txt");
    std::fs::write(&src, "pick abc\n").unwrap();
    let code = rebase::maybe_handle_git_editor_cli(&[
        "openkraken".into(),
        "--git-seq-editor".into(),
        src.to_string_lossy().into(),
        dst.to_string_lossy().into(),
    ]);
    assert_eq!(code, Some(0));
    assert_eq!(std::fs::read_to_string(&dst).unwrap(), "pick abc\n");

    let q_file = tmp.path().join("q.json");
    std::fs::write(&q_file, r#"["new msg"]"#).unwrap();
    let code2 = rebase::maybe_handle_git_editor_cli(&[
        "openkraken".into(),
        "--git-msg-editor".into(),
        q_file.to_string_lossy().into(),
        dst.to_string_lossy().into(),
    ]);
    assert_eq!(code2, Some(0));
    assert_eq!(std::fs::read_to_string(&dst).unwrap(), "new msg");

    // If openkraken binary is built next to target/debug, run full end-to-end interactive rebase!
    let exe_dir = std::env::current_exe().unwrap().parent().unwrap().parent().unwrap().to_path_buf();
    let bin_name = if cfg!(windows) { "openkraken.exe" } else { "openkraken" };
    let helper_bin = exe_dir.join(bin_name);
    if helper_bin.exists() {
        let steps = vec![
            RebaseStep {
                action: "reword".to_string(),
                sha: items[0].sha.clone(),
                message: Some("first-reworded".to_string()),
            },
            RebaseStep {
                action: "squash".to_string(),
                sha: items[1].sha.clone(),
                message: Some("combined commit".to_string()),
            },
        ];
        let res = rebase::start_interactive_rebase_with_helper(
            &repo,
            &base_sha,
            &steps,
            None,
            &helper_bin,
        )
        .await
        .unwrap();
        assert_eq!(res.status, "completed");
        let after = log::get_commit_graph(&repo, 20, 0, None, None)
            .await
            .unwrap();
        assert_eq!(after.len(), 2); // base + combined commit
        assert_eq!(after[0].subject, "combined commit");
    }
}

#[tokio::test]
async fn test_discover_git_repos_recursive() {
    let root = TempDir::new().unwrap();
    let r1 = root.path().join("alpha");
    let r2 = root.path().join("group").join("beta");
    let ignored = root.path().join("node_modules").join("skip-repo");

    runner::init_repo(&r1.to_string_lossy(), Some("main"))
        .await
        .unwrap();
    runner::init_repo(&r2.to_string_lossy(), Some("develop"))
        .await
        .unwrap();
    runner::init_repo(&ignored.to_string_lossy(), Some("main"))
        .await
        .unwrap();
    std::fs::create_dir_all(root.path().join("plain-folder")).unwrap();

    let found = runner::discover_git_repos(&root.path().to_string_lossy(), 5)
        .await
        .unwrap();
    let names: Vec<String> = found.iter().map(|r| r.name.clone()).collect();
    assert_eq!(names, vec!["alpha", "beta"]);
    assert_eq!(found[0].relative_path, "alpha");
    assert_eq!(found[1].relative_path, "group/beta");
}
