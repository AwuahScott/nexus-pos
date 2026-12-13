(.venv) PS C:\projects\POS\backend> python -m pytest -v
======================================== test session starts =========================================
platform win32 -- Python 3.13.16, pytest-9.2.0, pluggy-1.7.0 -- C:\projects\POS\backend\.venv\Scripts\python.exe
cachedir: .pytest_cache
rootdir: C:\projects\POS\backend
plugins: anyio-4.16.0
collected 3 items                                                                                     

tests/test_pos.py::test_super_admin_onboarding_and_tenant_isolation FAILED                      [ 33%]
tests/test_pos.py::test_atomic_checkout_and_insufficient_stock_rollback FAILED                  [ 66%]
tests/test_pos.py::test_password_reset_and_subscription_lockout PASSED                          [100%]

============================================== FAILURES ==============================================
__________________________ test_super_admin_onboarding_and_tenant_isolation __________________________

    def test_super_admin_onboarding_and_tenant_isolation():
        # 1. Setup Super Admin
        res = client.post(
            "/api/v1/auth/setup-super-admin",
            json={
                "platform_key": settings.platform_admin_key,
                "full_name": "Vendor Admin",
                "username": "superadmin",
                "password": "password123",
            },
        )
        assert res.status_code == 201
    
        login_res = client.post("/api/v1/auth/login", data={"username": "superadmin", "password": "password123"})
        super_token = login_res.json()["access_token"]
    
        # 2. Onboard Shop A & Shop B
        org_a = client.post(
            "/api/v1/super/organizations",
            headers=auth_header(super_token),
            json={
                "business_name": "Shop A Ltd",
                "owner_full_name": "Owner A",
                "username": "ownera",
                "password": "password123",
                "max_shops": 1,
                "initial_days": 30,
            },
        )
        assert org_a.status_code == 201
    
        org_b = client.post(
            "/api/v1/super/organizations",
            headers=auth_header(super_token),
            json={
                "business_name": "Shop B Ltd",
                "owner_full_name": "Owner B",
                "username": "ownerb",
                "password": "password123",
                "max_shops": 1,
                "initial_days": 30,
            },
        )
        assert org_b.status_code == 201
    
        # 3. Owner A creates a branch; Owner B must NOT see it
        token_a = client.post("/api/v1/auth/login", data={"username": "ownera", "password": "password123"}).json()["access_token"]
        token_b = client.post("/api/v1/auth/login", data={"username": "ownerb", "password": "password123"}).json()["access_token"]
    
>       shop_res = client.post(
            "/api/v1/shops",
            headers=auth_header(token_a),
            json={"name": "Sunyani Main", "location": "Sunyani"},
        )

tests\test_pos.py:88: 
_ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ 
.venv\Lib\site-packages\httpx\_client.py:1144: in post
    return self.request(
.venv\Lib\site-packages\starlette\testclient.py:518: in request
    return super().request(
.venv\Lib\site-packages\httpx\_client.py:825: in request
    return self.send(request, auth=auth, follow_redirects=follow_redirects)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv\Lib\site-packages\httpx\_client.py:928: in send
    raise exc
.venv\Lib\site-packages\httpx\_client.py:922: in send
    response.read()
.venv\Lib\site-packages\httpx\_models.py:881: in read
    self._content = b"".join(self.iter_bytes())
                    ^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv\Lib\site-packages\httpx\_models.py:897: in iter_bytes
    for raw_bytes in self.iter_raw():
                     ^^^^^^^^^^^^^^^
.venv\Lib\site-packages\httpx\_models.py:951: in iter_raw
    for raw_stream_bytes in self.stream:
                            ^^^^^^^^^^^
.venv\Lib\site-packages\httpx\_client.py:153: in __iter__
    for chunk in self._stream:
                 ^^^^^^^^^^^^
.venv\Lib\site-packages\starlette\testclient.py:384: in iter_body
    exit_stack.close()
C:\Program Files\Python313\Lib\contextlib.py:627: in close
    self.__exit__(None, None, None)
C:\Program Files\Python313\Lib\contextlib.py:619: in __exit__
    raise exc
C:\Program Files\Python313\Lib\contextlib.py:604: in __exit__
    if cb(*exc_details):
       ^^^^^^^^^^^^^^^^
.venv\Lib\site-packages\starlette\testclient.py:399: in close_app
    raise exception
.venv\Lib\site-packages\anyio\from_thread.py:272: in _call_func
    retval = await retval_or_awaitable
             ^^^^^^^^^^^^^^^^^^^^^^^^^
.venv\Lib\site-packages\starlette\testclient.py:366: in run_app
    await self.app(scope, receive, send)
.venv\Lib\site-packages\fastapi\applications.py:1222: in __call__
    await super().__call__(scope, receive, send)
.venv\Lib\site-packages\starlette\applications.py:96: in __call__
    await self.middleware_stack(scope, receive, send)
.venv\Lib\site-packages\starlette\middleware\errors.py:186: in __call__
    raise exc
.venv\Lib\site-packages\starlette\middleware\errors.py:164: in __call__
    await self.app(scope, receive, _send)
.venv\Lib\site-packages\fastapi\telemetry\_asgi.py:164: in __call__
    await self.app(scope, receive, send)
.venv\Lib\site-packages\fastapi\_body_limit.py:80: in __call__
    await self.app(scope, receive, send)
.venv\Lib\site-packages\starlette\middleware\cors.py:91: in __call__
    await self.simple_response(scope, receive, send, request_headers=headers)
.venv\Lib\site-packages\starlette\middleware\cors.py:149: in simple_response
    await self.app(scope, receive, send)
.venv\Lib\site-packages\starlette\middleware\exceptions.py:63: in __call__
    await wrap_app_handling_exceptions(self.app, conn)(scope, receive, send)
.venv\Lib\site-packages\starlette\_exception_handler.py:53: in wrapped_app
    raise exc
.venv\Lib\site-packages\starlette\_exception_handler.py:42: in wrapped_app
    await app(scope, receive, sender)
.venv\Lib\site-packages\fastapi\middleware\asyncexitstack.py:18: in __call__
    await self.app(scope, receive, send)
.venv\Lib\site-packages\starlette\routing.py:683: in __call__
    await self.middleware_stack(scope, receive, send)
.venv\Lib\site-packages\fastapi\routing.py:2965: in app
    await route.handle(scope, receive, send)
.venv\Lib\site-packages\fastapi\routing.py:1922: in handle
    await self.original_router.handle(scope, receive, send)
.venv\Lib\site-packages\fastapi\routing.py:3051: in handle
    await included_router._handle_selected(scope, receive, send)
.venv\Lib\site-packages\fastapi\routing.py:1951: in _handle_selected
    await original_route.handle(scope, receive, send)
.venv\Lib\site-packages\fastapi\routing.py:1379: in handle
    await effective_context.app(scope, receive, send)
.venv\Lib\site-packages\fastapi\routing.py:179: in app
    await wrap_app_handling_exceptions(app, request)(scope, receive, send)
.venv\Lib\site-packages\starlette\_exception_handler.py:53: in wrapped_app
    raise exc
.venv\Lib\site-packages\starlette\_exception_handler.py:42: in wrapped_app
    await app(scope, receive, sender)
.venv\Lib\site-packages\fastapi\routing.py:165: in app
    response = await f(request)
               ^^^^^^^^^^^^^^^^
.venv\Lib\site-packages\fastapi\routing.py:535: in app
    solved_result = await solve_dependencies(
.venv\Lib\site-packages\fastapi\dependencies\utils.py:764: in solve_dependencies
    solved_result = await solve_dependencies(
.venv\Lib\site-packages\fastapi\dependencies\utils.py:805: in solve_dependencies
    solved = await run_in_threadpool(call, **solved_result.values)
             ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv\Lib\site-packages\starlette\concurrency.py:34: in run_in_threadpool
    return await anyio.to_thread.run_sync(func)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv\Lib\site-packages\anyio\to_thread.py:65: in run_sync
    return await get_async_backend().run_sync_in_worker_thread(
.venv\Lib\site-packages\anyio\_backends\_asyncio.py:2779: in run_sync_in_worker_thread
    return await future
           ^^^^^^^^^^^^
.venv\Lib\site-packages\anyio\_backends\_asyncio.py:1124: in run
    result = context.run(func, *args)
             ^^^^^^^^^^^^^^^^^^^^^^^^
_ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ 

token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJvd25lcmEiLCJvcmdfaWQiOjEsInJvbGUiOiJhZG1pbiIsImV4cCI6MTc5NzIwODYxNH0.GsJW0WzdCb6Q9PczVO-OcQWnPpo0xmig7Z1BBx5j4gI'
db = <sqlalchemy.orm.session.Session object at 0x000001E6315627A0>

    def get_current_user(
        token: Annotated[str, Depends(oauth2_scheme)],
        db: Session = Depends(get_db),
    ) -> models.User:
        credentials_exception = HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired login session.",
            headers={"WWW-Authenticate": "Bearer"},
        )
        try:
            payload = jwt.decode(token, settings.secret_key, algorithms=[settings.algorithm])
            username: str | None = payload.get("sub")
            if username is None:
                raise credentials_exception
        except jwt.PyJWTError:
            raise credentials_exception
    
        user = db.scalars(
            select(models.User)
            .options(selectinload(models.User.organization))
            .where(models.User.username == username)
        ).first()
    
        if not user or not user.is_active:
            raise credentials_exception
    
        # Super Admin bypasses organization subscription checks
        if user.role == "super_admin":
            return user
    
        plat = get_or_create_platform_settings(db)
        org = user.organization
    
        if not org or not org.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "code": "ACCOUNT_SUSPENDED",
                    "message": "Your business account has been suspended. Send MoMo renewal to restore access.",
                    "momo_number": plat.momo_number,
                    "momo_name": plat.momo_name,
                    "support_whatsapp": plat.support_whatsapp,
                    "monthly_price_ghs": str(plat.monthly_price_ghs),
                },
            )
    
        # Automatic expiration check (including grace period)
        now = datetime.now(timezone.utc)
        cutoff = org.subscription_expires_at + timedelta(days=plat.grace_period_days)
>       if now > cutoff:
           ^^^^^^^^^^^^
E       TypeError: can't compare offset-naive and offset-aware datetimes

app\auth.py:87: TypeError
________________________ test_atomic_checkout_and_insufficient_stock_rollback ________________________

    def test_atomic_checkout_and_insufficient_stock_rollback():
        client.post(
            "/api/v1/auth/setup-super-admin",
            json={"platform_key": settings.platform_admin_key, "full_name": "Vendor", "username": "super", "password": "password123"},
        )
        super_token = client.post("/api/v1/auth/login", data={"username": "super", "password": "password123"}).json()["access_token"]
    
        client.post(
            "/api/v1/super/organizations",
            headers=auth_header(super_token),
            json={"business_name": "Test Mart", "owner_full_name": "Kojo", "username": "kojo", "password": "password123"},
        )
        token = client.post("/api/v1/auth/login", data={"username": "kojo", "password": "password123"}).json()["access_token"]
>       shop_id = client.post("/api/v1/shops", headers=auth_header(token), json={"name": "Branch 1", "location": "Odumase"}).json()["id"]
                  ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

tests\test_pos.py:120: 
_ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ 
.venv\Lib\site-packages\httpx\_client.py:1144: in post
    return self.request(
.venv\Lib\site-packages\starlette\testclient.py:518: in request
    return super().request(
.venv\Lib\site-packages\httpx\_client.py:825: in request
    return self.send(request, auth=auth, follow_redirects=follow_redirects)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv\Lib\site-packages\httpx\_client.py:928: in send
    raise exc
.venv\Lib\site-packages\httpx\_client.py:922: in send
    response.read()
.venv\Lib\site-packages\httpx\_models.py:881: in read
    self._content = b"".join(self.iter_bytes())
                    ^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv\Lib\site-packages\httpx\_models.py:897: in iter_bytes
    for raw_bytes in self.iter_raw():
                     ^^^^^^^^^^^^^^^
.venv\Lib\site-packages\httpx\_models.py:951: in iter_raw
    for raw_stream_bytes in self.stream:
                            ^^^^^^^^^^^
.venv\Lib\site-packages\httpx\_client.py:153: in __iter__
    for chunk in self._stream:
                 ^^^^^^^^^^^^
.venv\Lib\site-packages\starlette\testclient.py:384: in iter_body
    exit_stack.close()
C:\Program Files\Python313\Lib\contextlib.py:627: in close
    self.__exit__(None, None, None)
C:\Program Files\Python313\Lib\contextlib.py:619: in __exit__
    raise exc
C:\Program Files\Python313\Lib\contextlib.py:604: in __exit__
    if cb(*exc_details):
       ^^^^^^^^^^^^^^^^
.venv\Lib\site-packages\starlette\testclient.py:399: in close_app
    raise exception
.venv\Lib\site-packages\anyio\from_thread.py:272: in _call_func
    retval = await retval_or_awaitable
             ^^^^^^^^^^^^^^^^^^^^^^^^^
.venv\Lib\site-packages\starlette\testclient.py:366: in run_app
    await self.app(scope, receive, send)
.venv\Lib\site-packages\fastapi\applications.py:1222: in __call__
    await super().__call__(scope, receive, send)
.venv\Lib\site-packages\starlette\applications.py:96: in __call__
    await self.middleware_stack(scope, receive, send)
.venv\Lib\site-packages\starlette\middleware\errors.py:186: in __call__
    raise exc
.venv\Lib\site-packages\starlette\middleware\errors.py:164: in __call__
    await self.app(scope, receive, _send)
.venv\Lib\site-packages\fastapi\telemetry\_asgi.py:164: in __call__
    await self.app(scope, receive, send)
.venv\Lib\site-packages\fastapi\_body_limit.py:80: in __call__
    await self.app(scope, receive, send)
.venv\Lib\site-packages\starlette\middleware\cors.py:91: in __call__
    await self.simple_response(scope, receive, send, request_headers=headers)
.venv\Lib\site-packages\starlette\middleware\cors.py:149: in simple_response
    await self.app(scope, receive, send)
.venv\Lib\site-packages\starlette\middleware\exceptions.py:63: in __call__
    await wrap_app_handling_exceptions(self.app, conn)(scope, receive, send)
.venv\Lib\site-packages\starlette\_exception_handler.py:53: in wrapped_app
    raise exc
.venv\Lib\site-packages\starlette\_exception_handler.py:42: in wrapped_app
    await app(scope, receive, sender)
.venv\Lib\site-packages\fastapi\middleware\asyncexitstack.py:18: in __call__
    await self.app(scope, receive, send)
.venv\Lib\site-packages\starlette\routing.py:683: in __call__
    await self.middleware_stack(scope, receive, send)
.venv\Lib\site-packages\fastapi\routing.py:2965: in app
    await route.handle(scope, receive, send)
.venv\Lib\site-packages\fastapi\routing.py:1922: in handle
    await self.original_router.handle(scope, receive, send)
.venv\Lib\site-packages\fastapi\routing.py:3051: in handle
    await included_router._handle_selected(scope, receive, send)
.venv\Lib\site-packages\fastapi\routing.py:1951: in _handle_selected
    await original_route.handle(scope, receive, send)
.venv\Lib\site-packages\fastapi\routing.py:1379: in handle
    await effective_context.app(scope, receive, send)
.venv\Lib\site-packages\fastapi\routing.py:179: in app
    await wrap_app_handling_exceptions(app, request)(scope, receive, send)
.venv\Lib\site-packages\starlette\_exception_handler.py:53: in wrapped_app
    raise exc
.venv\Lib\site-packages\starlette\_exception_handler.py:42: in wrapped_app
    await app(scope, receive, sender)
.venv\Lib\site-packages\fastapi\routing.py:165: in app
    response = await f(request)
               ^^^^^^^^^^^^^^^^
.venv\Lib\site-packages\fastapi\routing.py:535: in app
    solved_result = await solve_dependencies(
.venv\Lib\site-packages\fastapi\dependencies\utils.py:764: in solve_dependencies
    solved_result = await solve_dependencies(
.venv\Lib\site-packages\fastapi\dependencies\utils.py:805: in solve_dependencies
    solved = await run_in_threadpool(call, **solved_result.values)
             ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv\Lib\site-packages\starlette\concurrency.py:34: in run_in_threadpool
    return await anyio.to_thread.run_sync(func)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv\Lib\site-packages\anyio\to_thread.py:65: in run_sync
    return await get_async_backend().run_sync_in_worker_thread(
.venv\Lib\site-packages\anyio\_backends\_asyncio.py:2779: in run_sync_in_worker_thread
    return await future
           ^^^^^^^^^^^^
.venv\Lib\site-packages\anyio\_backends\_asyncio.py:1124: in run
    result = context.run(func, *args)
             ^^^^^^^^^^^^^^^^^^^^^^^^
_ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ 

token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJrb2pvIiwib3JnX2lkIjoxLCJyb2xlIjoiYWRtaW4iLCJleHAiOjE3OTcyMDg2MTZ9.j42Ia7s3nezzlVYkiMcDaSBv317yXLj_iGJt7CCrJmY'
db = <sqlalchemy.orm.session.Session object at 0x000001E6316072F0>

    def get_current_user(
        token: Annotated[str, Depends(oauth2_scheme)],
        db: Session = Depends(get_db),
    ) -> models.User:
        credentials_exception = HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired login session.",
            headers={"WWW-Authenticate": "Bearer"},
        )
        try:
            payload = jwt.decode(token, settings.secret_key, algorithms=[settings.algorithm])
            username: str | None = payload.get("sub")
            if username is None:
                raise credentials_exception
        except jwt.PyJWTError:
            raise credentials_exception
    
        user = db.scalars(
            select(models.User)
            .options(selectinload(models.User.organization))
            .where(models.User.username == username)
        ).first()
    
        if not user or not user.is_active:
            raise credentials_exception
    
        # Super Admin bypasses organization subscription checks
        if user.role == "super_admin":
            return user
    
        plat = get_or_create_platform_settings(db)
        org = user.organization
    
        if not org or not org.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "code": "ACCOUNT_SUSPENDED",
                    "message": "Your business account has been suspended. Send MoMo renewal to restore access.",
                    "momo_number": plat.momo_number,
                    "momo_name": plat.momo_name,
                    "support_whatsapp": plat.support_whatsapp,
                    "monthly_price_ghs": str(plat.monthly_price_ghs),
                },
            )
    
        # Automatic expiration check (including grace period)
        now = datetime.now(timezone.utc)
        cutoff = org.subscription_expires_at + timedelta(days=plat.grace_period_days)
>       if now > cutoff:
           ^^^^^^^^^^^^
E       TypeError: can't compare offset-naive and offset-aware datetimes

app\auth.py:87: TypeError
========================================== warnings summary ==========================================
.venv\Lib\site-packages\fastapi\testclient.py:1
  C:\projects\POS\backend\.venv\Lib\site-packages\fastapi\testclient.py:1: StarletteDeprecationWarning: Using `httpx` with `starlette.testclient` is deprecated; install `httpx2` instead.
    from starlette.testclient import TestClient as TestClient  # noqa

-- Docs: https://docs.pytest.org/en/stable/how-to/capture-warnings.html
====================================== short test summary info =======================================
FAILED tests/test_pos.py::test_super_admin_onboarding_and_tenant_isolation - TypeError: can't compare offset-naive and offset-aware datetimes
FAILED tests/test_pos.py::test_atomic_checkout_and_insufficient_stock_rollback - TypeError: can't compare offset-naive and offset-aware datetimes
=============================== 2 failed, 1 passed, 1 warning in 5.56s ===============================
(.venv) PS C:\projects\POS\backend> python -m pytest -v
======================================== test session starts =========================================
platform win32 -- Python 3.13.16, pytest-9.2.0, pluggy-1.7.0 -- C:\projects\POS\backend\.venv\Scripts\python.exe
cachedir: .pytest_cache
rootdir: C:\projects\POS\backend
plugins: anyio-4.16.0
collected 3 items                                                                                     

tests/test_pos.py::test_super_admin_onboarding_and_tenant_isolation PASSED                      [ 33%]
tests/test_pos.py::test_atomic_checkout_and_insufficient_stock_rollback PASSED                  [ 66%]
tests/test_pos.py::test_password_reset_and_subscription_lockout PASSED                          [100%]

========================================== warnings summary ==========================================
.venv\Lib\site-packages\fastapi\testclient.py:1
  C:\projects\POS\backend\.venv\Lib\site-packages\fastapi\testclient.py:1: StarletteDeprecationWarning: Using `httpx` with `starlette.testclient` is deprecated; install `httpx2` instead.
    from starlette.testclient import TestClient as TestClient  # noqa

-- Docs: https://docs.pytest.org/en/stable/how-to/capture-warnings.html
==================================== 3 passed, 1 warning in 3.48s ====================================
(.venv) PS C:\projects\POS\backend> 